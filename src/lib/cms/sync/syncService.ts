import { asc, eq, inArray, sql } from "drizzle-orm";
import type { CmsPageData } from "@/content/types";
import { audit_logs } from "@/db/schema/audit";
import { cms_documents, cms_media_assets, cms_pages } from "@/db/schema/cms";
import { settings } from "@/db/schema/config";
import type { SessionUser } from "@/lib/auth/session";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { hydrateCmsContent, validateCmsContent, type CmsContent } from "../content";
import { mergeWithSystemPageDefaults } from "../pagesMapper";
import {
  exportPublishedSnapshot,
  sanitizeSyncError,
  verifyExportedSnapshotIntegrity,
  type ExportSnapshotResult,
  type MediaAssetBinaryInput,
} from "./exportPublished";
import { collectReferencedMediaIds, hasLocalMediaAsset, persistLocalMediaAsset } from "./mediaSync";
import { computeCanonicalSha256, isReadOnlyRuntime, readRawSyncManifest, readValidatedSnapshot, sortPagesCanonical } from "./snapshot";
import { verifyGeneratedContentIntegrity } from "./sourceExport";
import type { CmsPersistedSyncRecord, CmsSyncReport, CmsSyncStatusCode } from "./types";

const SYNC_SETTINGS_KEY = "cms_sync_state";
const RUNTIME_ERROR_KEY = "__aroushCmsSyncRuntimeError";
const RUNTIME_INIT_KEY = "__aroushCmsSyncRuntimeErrorVersion";

function withQueryTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(onTimeout());
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(onTimeout());
        }
      }
    );
  });
}

function setRuntimeSyncError(version: number | null, message: string | null): void {
  const holder = globalThis as Record<string, unknown>;
  holder[RUNTIME_ERROR_KEY] = message;
  holder[RUNTIME_INIT_KEY] = version;
}

function getRuntimeSyncError(): { version: number | null; message: string | null } {
  const holder = globalThis as Record<string, unknown>;
  return {
    version: typeof holder[RUNTIME_INIT_KEY] === "number" ? (holder[RUNTIME_INIT_KEY] as number) : null,
    message: typeof holder[RUNTIME_ERROR_KEY] === "string" ? (holder[RUNTIME_ERROR_KEY] as string) : null,
  };
}

interface DatabaseSnapshotSource {
  available: true;
  hasDocument: boolean;
  publishedVersion: number;
  content: CmsContent | null;
  pages: CmsPageData[];
  assetIds: Set<string>;
  missingLocalMedia: MediaAssetBinaryInput[];
  syncRecord: CmsPersistedSyncRecord | null;
}

async function loadDatabaseSnapshotSource(
  timeoutMs = 5000,
  includeMissingBinaries = false
): Promise<DatabaseSnapshotSource | { available: false; error: string }> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { available: false, error: "Database connection string is not configured." };
  }
  try {
    const { db } = await import("@/db");
    const task = (async (): Promise<DatabaseSnapshotSource> => {
      const [[docRow], pageRows, assetMetaRows, [syncRow]] = await Promise.all([
        db.select().from(cms_documents).where(eq(cms_documents.key, "website")).limit(1),
        db.select().from(cms_pages).orderBy(asc(cms_pages.created_at)),
        db
          .select({
            id: cms_media_assets.id,
          })
          .from(cms_media_assets)
          .limit(500),
        db.select({ value: settings.value }).from(settings).where(eq(settings.key, SYNC_SETTINGS_KEY)).limit(1),
      ]);

      const pages = mergeWithSystemPageDefaults(pageRows);
      const publishedContent = docRow ? hydrateCmsContent(docRow.published) : null;
      const assetIds = new Set(assetMetaRows.map((a) => a.id.toLowerCase()));
      const missingLocalMedia: MediaAssetBinaryInput[] = [];

      if (includeMissingBinaries && !isReadOnlyRuntime()) {
        const referencedIds = publishedContent
          ? new Set(collectReferencedMediaIds(publishedContent, pages.filter((p) => p.status === "published")))
          : new Set<string>();
        const uncachedIds = assetMetaRows
          .filter((a) => !hasLocalMediaAsset(a.id) && (referencedIds.size === 0 || referencedIds.has(a.id.toLowerCase())))
          .map((a) => a.id);

        const simulatedFailure =
          process.env.NODE_ENV !== "production" && process.env.CMS_SIMULATE_EXPORT_FAILURE === "1";

        for (let i = 0; i < uncachedIds.length; i += 4) {
          const chunk = uncachedIds.slice(i, i + 4);
          const binaryRows = await db
            .select({
              id: cms_media_assets.id,
              filename: cms_media_assets.filename,
              alt: cms_media_assets.alt,
              caption: cms_media_assets.caption,
              mime_type: cms_media_assets.mime_type,
              byte_size: cms_media_assets.byte_size,
              width: cms_media_assets.width,
              height: cms_media_assets.height,
              folder: cms_media_assets.folder,
              data_base64: cms_media_assets.data_base64,
            })
            .from(cms_media_assets)
            .where(inArray(cms_media_assets.id, chunk));

          for (const row of binaryRows) {
            const input: MediaAssetBinaryInput = {
              id: row.id,
              filename: row.filename,
              alt: row.alt,
              caption: row.caption,
              mimeType: row.mime_type,
              byteSize: row.byte_size,
              width: row.width,
              height: row.height,
              folder: row.folder,
              buffer: Buffer.from(row.data_base64, "base64"),
            };
            if (simulatedFailure) {
              missingLocalMedia.push(input);
            } else {
              persistLocalMediaAsset(input);
            }
          }
        }
      }

      const syncRecord =
        syncRow?.value && typeof syncRow.value === "object"
          ? (syncRow.value as CmsPersistedSyncRecord)
          : null;

      return {
        available: true,
        hasDocument: Boolean(docRow),
        publishedVersion: docRow?.published_version ?? 0,
        content: publishedContent,
        pages,
        assetIds,
        missingLocalMedia,
        syncRecord,
      };
    })();

    let timedOut = false;
    const outcome = await withQueryTimeout<DatabaseSnapshotSource | null>(task, timeoutMs, () => {
      timedOut = true;
      return null;
    });
    if (timedOut || outcome === null) {
      return { available: false, error: "Database connection timed out while reading CMS status." };
    }
    return outcome;
  } catch (error) {
    return { available: false, error: sanitizeSyncError(error) };
  }
}

async function persistDbSyncRecord(
  record: CmsPersistedSyncRecord,
  actor?: SessionUser,
  auditAction?: string
): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) return;
  try {
    const { db } = await import("@/db");
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(9431)`);
      const [existingRow] = await tx
        .select({ value: settings.value })
        .from(settings)
        .where(eq(settings.key, SYNC_SETTINGS_KEY))
        .limit(1);
      const existingRec =
        existingRow?.value && typeof existingRow.value === "object"
          ? (existingRow.value as Partial<CmsPersistedSyncRecord>)
          : null;
      if (
        existingRec &&
        typeof existingRec.lastPublishedVersion === "number" &&
        existingRec.lastPublishedVersion > record.lastPublishedVersion &&
        existingRec.status === "synced"
      ) {
        return;
      }

      await tx
        .insert(settings)
        .values({ key: SYNC_SETTINGS_KEY, value: record })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: record, updated_at: new Date() },
        });

      if (actor && auditAction) {
        await tx.insert(audit_logs).values({
          performed_by_id: actor.id,
          performed_by_name: actor.name,
          actor_role: actor.role,
          action: auditAction,
          action_type: "UPDATE",
          category: "cms",
          target: "cms:sync",
          entity_type: "cms_sync",
          entity_id: "website",
          details: record.lastError
            ? `Sync ${record.status} (v${record.lastPublishedVersion}): ${record.lastError}`
            : `Sync ${record.status} (v${record.lastExportedVersion})`,
          outcome: record.status === "failed" ? "FAILURE" : "SUCCESS",
          source_portal: actor.role === "academy-admin" ? "admin" : "developer",
        });
      }
    });
  } catch (error) {
    console.error("[cms/sync] persist_db_record_failed", error instanceof Error ? error.name : "db_error");
  }
}

export async function verifyDatabaseMediaReferences(
  content: CmsContent,
  pages: Pick<CmsPageData, "seo">[] = []
): Promise<string[]> {
  const referencedIds = collectReferencedMediaIds(content, pages);
  if (referencedIds.length === 0 || !process.env.DATABASE_URL?.trim()) return [];
  const { db } = await import("@/db");
  const existingRows = await db
    .select({ id: cms_media_assets.id })
    .from(cms_media_assets)
    .where(inArray(cms_media_assets.id, referencedIds));
  const dbIds = new Set(existingRows.map((r) => r.id.toLowerCase()));
  return referencedIds.filter((id) => !dbIds.has(id) && !hasLocalMediaAsset(id));
}

export async function syncPublishedFromDatabase(options?: {
  actor?: SessionUser;
  onlyIfNeeded?: boolean;
  readOnly?: boolean;
  force?: boolean;
  auditAction?: string;
}): Promise<{
  ok: boolean;
  written: boolean;
  skippedReadOnly?: boolean;
  dbAvailable: boolean;
  publishedVersion: number | null;
  error: string | null;
}> {
  const dbSource = await loadDatabaseSnapshotSource(6000, !options?.readOnly && !isReadOnlyRuntime());
  if (!dbSource.available) {
    setRuntimeSyncError(null, dbSource.error);
    return {
      ok: false,
      written: false,
      dbAvailable: false,
      publishedVersion: null,
      error: dbSource.error,
    };
  }

  if (!dbSource.hasDocument || !dbSource.content) {
    const snap = readValidatedSnapshot();
    const msg = snap.ok
      ? "Database has no published CMS document yet; existing snapshot preserved."
      : "No published CMS document exists in the database yet.";
    return {
      ok: false,
      written: false,
      dbAvailable: true,
      publishedVersion: null,
      error: msg,
    };
  }

  const hydratedContent = dbSource.content;
  if (!validateCmsContent(hydratedContent)) {
    const msg = "Database published CMS document failed schema validation.";
    if (!options?.readOnly) {
      await persistDbSyncRecord(
        {
          status: "failed",
          lastPublishedVersion: dbSource.publishedVersion,
          lastExportedVersion: readValidatedSnapshot().ok ? readValidatedSnapshot().manifest!.publishedVersion : 0,
          lastExportedAt: null,
          contentChecksum: null,
          pagesChecksum: null,
          mediaVerifiedCount: 0,
          mediaMissingIds: [],
          lastError: msg,
          updatedAt: new Date().toISOString(),
        },
        options?.actor,
        options?.auditAction ? `${options.auditAction}_failed` : undefined
      );
    }
    return { ok: false, written: false, dbAvailable: true, publishedVersion: dbSource.publishedVersion, error: msg };
  }

  const snapBefore = readValidatedSnapshot();
  if (snapBefore.ok && snapBefore.manifest.publishedVersion > dbSource.publishedVersion && !options?.force) {
    const msg = `Existing snapshot v${snapBefore.manifest.publishedVersion} is newer than database v${dbSource.publishedVersion}; skipped overwrite.`;
    setRuntimeSyncError(dbSource.publishedVersion, msg);
    if (!options?.readOnly) {
      await persistDbSyncRecord(
        {
          status: "failed",
          lastPublishedVersion: dbSource.publishedVersion,
          lastExportedVersion: snapBefore.manifest.publishedVersion,
          lastExportedAt: snapBefore.manifest.exportedAt,
          contentChecksum: snapBefore.manifest.contentChecksum,
          pagesChecksum: snapBefore.manifest.pagesChecksum,
          mediaVerifiedCount: snapBefore.manifest.mediaVerifiedCount,
          mediaMissingIds: snapBefore.manifest.mediaMissingIds,
          lastError: msg,
          updatedAt: new Date().toISOString(),
        },
        options?.actor,
        options?.auditAction ? `${options.auditAction}_failed` : undefined
      );
    }
    return { ok: false, written: false, dbAvailable: true, publishedVersion: dbSource.publishedVersion, error: msg };
  }

  const exportRes: ExportSnapshotResult = await exportPublishedSnapshot({
    content: hydratedContent,
    pages: dbSource.pages,
    publishedVersion: dbSource.publishedVersion,
    mediaAssets: dbSource.missingLocalMedia,
    existingAssetIds: dbSource.assetIds,
    force: options?.force,
  });

  if (!exportRes.ok) {
    setRuntimeSyncError(dbSource.publishedVersion, exportRes.error);
    if (!options?.readOnly) {
      await persistDbSyncRecord(
        {
          status: "failed",
          lastPublishedVersion: dbSource.publishedVersion,
          lastExportedVersion: exportRes.manifest?.publishedVersion ?? 0,
          lastExportedAt: exportRes.manifest?.exportedAt ?? null,
          contentChecksum: exportRes.manifest?.contentChecksum ?? null,
          pagesChecksum: exportRes.manifest?.pagesChecksum ?? null,
          mediaVerifiedCount: exportRes.manifest?.mediaVerifiedCount ?? 0,
          mediaMissingIds: exportRes.manifest?.mediaMissingIds ?? [],
          lastError: exportRes.error,
          updatedAt: new Date().toISOString(),
        },
        options?.actor,
        options?.auditAction ? `${options.auditAction}_failed` : "cms_sync_failed"
      );
    }
    return {
      ok: false,
      written: false,
      dbAvailable: true,
      publishedVersion: dbSource.publishedVersion,
      error: exportRes.error,
    };
  }

  if (exportRes.skippedReadOnly) {
    const missingCount = exportRes.manifest.mediaMissingIds.length;
    const errMsg = missingCount > 0
      ? `Missing referenced media assets on read-only runtime: ${exportRes.manifest.mediaMissingIds.join(", ")}`
      : null;
    setRuntimeSyncError(dbSource.publishedVersion, errMsg);
    const onDiskSnap = readValidatedSnapshot();
    const onDiskVersion = onDiskSnap.ok ? onDiskSnap.manifest.publishedVersion : 0;
    const onDiskExportedAt = onDiskSnap.ok ? onDiskSnap.manifest.exportedAt : null;
    const onDiskMatches =
      onDiskSnap.ok &&
      onDiskSnap.manifest.publishedVersion === dbSource.publishedVersion &&
      onDiskSnap.manifest.contentChecksum === exportRes.manifest.contentChecksum &&
      onDiskSnap.manifest.pagesChecksum === exportRes.manifest.pagesChecksum;
    if (!options?.readOnly) {
      await persistDbSyncRecord(
        {
          status: missingCount > 0 ? "failed" : onDiskMatches ? "synced" : "pending",
          lastPublishedVersion: dbSource.publishedVersion,
          lastExportedVersion: onDiskVersion,
          lastExportedAt: onDiskExportedAt,
          contentChecksum: onDiskSnap.ok ? onDiskSnap.manifest.contentChecksum : null,
          pagesChecksum: onDiskSnap.ok ? onDiskSnap.manifest.pagesChecksum : null,
          mediaVerifiedCount: exportRes.manifest.mediaVerifiedCount,
          mediaMissingIds: exportRes.manifest.mediaMissingIds,
          lastError: errMsg,
          updatedAt: new Date().toISOString(),
        },
        options?.actor,
        options?.auditAction ? `${options.auditAction}_${missingCount > 0 ? "failed" : "readonly"}` : undefined
      );
    }
    return {
      ok: missingCount === 0,
      written: false,
      skippedReadOnly: true,
      dbAvailable: true,
      publishedVersion: dbSource.publishedVersion,
      error: errMsg,
    };
  }

  setRuntimeSyncError(dbSource.publishedVersion, null);
  const record: CmsPersistedSyncRecord = {
    status: "synced",
    lastPublishedVersion: dbSource.publishedVersion,
    lastExportedVersion: exportRes.manifest.publishedVersion,
    lastExportedAt: exportRes.manifest.exportedAt,
    contentChecksum: exportRes.manifest.contentChecksum,
    pagesChecksum: exportRes.manifest.pagesChecksum,
    mediaVerifiedCount: exportRes.manifest.mediaVerifiedCount,
    mediaMissingIds: exportRes.manifest.mediaMissingIds,
    lastError: null,
    updatedAt: new Date().toISOString(),
  };
  if (!options?.readOnly && (exportRes.written || dbSource.syncRecord?.status !== "synced")) {
    await persistDbSyncRecord(
      record,
      options?.actor,
      options?.auditAction ? `${options.auditAction}_succeeded` : undefined
    );
  }

  return {
    ok: true,
    written: exportRes.written,
    dbAvailable: true,
    publishedVersion: dbSource.publishedVersion,
    error: null,
  };
}

export async function getCmsSyncReport(options?: { requireDatabaseCheck?: boolean }): Promise<CmsSyncReport> {
  const dbConfigured = Boolean(process.env.DATABASE_URL?.trim());
  const snap = readValidatedSnapshot();
  const rawManifest = readRawSyncManifest();
  const runtimeErr = getRuntimeSyncError();

  const snapshotExists = snap.ok || rawManifest !== null;
  const snapshotValid = snap.ok;
  const exportedVersion = snap.ok ? snap.manifest.publishedVersion : rawManifest?.publishedVersion ?? null;
  const lastExportedAt = snap.ok ? snap.manifest.exportedAt : rawManifest?.exportedAt ?? null;
  const contentChecksum = snap.ok ? snap.manifest.contentChecksum : rawManifest?.contentChecksum ?? null;
  const pagesChecksum = snap.ok ? snap.manifest.pagesChecksum : rawManifest?.pagesChecksum ?? null;

  const checkDb = options?.requireDatabaseCheck ?? isCmsDatabaseEnabled();
  const dbSource = checkDb
    ? await loadDatabaseSnapshotSource(7000, false)
    : { available: false as const, error: dbConfigured ? "Server authentication mode is disabled." : "Database is not configured." };

  if (!dbSource.available) {
    const offlineSourceCheck = verifyGeneratedContentIntegrity(
      snap.ok
        ? {
            publishedVersion: snap.manifest.publishedVersion,
            contentChecksum: snap.manifest.contentChecksum,
            pagesChecksum: snap.manifest.pagesChecksum,
          }
        : undefined
    );
    const activeSource = snapshotValid ? "snapshot_fallback" : "initial_defaults";
    const status: CmsSyncStatusCode = snapshotValid ? "snapshot_fallback" : "db_unavailable";
    return {
      status,
      readOnlyRuntime: isReadOnlyRuntime(),
      dbConfigured,
      dbAvailable: false,
      dbPublishedVersion: null,
      snapshotExists,
      snapshotValid,
      exportedVersion,
      lastExportedAt,
      contentChecksum,
      pagesChecksum,
      isSnapshotUpToDate: false,
      snapshotAheadOfDb: false,
      sourceGeneratedValid: offlineSourceCheck.ok,
      sourceUpToDate: offlineSourceCheck.ok && snapshotValid,
      sourceExportedVersion: offlineSourceCheck.metadata?.publishedVersion ?? null,
      mediaVerifiedCount: snap.ok ? snap.manifest.mediaVerifiedCount : rawManifest?.mediaVerifiedCount ?? 0,
      mediaMissingCount: snap.ok ? snap.manifest.mediaMissingIds.length : rawManifest?.mediaMissingIds?.length ?? 0,
      mediaMissingIds: snap.ok ? snap.manifest.mediaMissingIds : rawManifest?.mediaMissingIds ?? [],
      mediaSyncStatus: snap.ok ? snap.manifest.mediaSyncStatus : rawManifest?.mediaSyncStatus ?? "missing",
      activeContentSource: activeSource,
      lastError: dbConfigured ? dbSource.error : null,
    };
  }

  const dbPublishedVersion = dbSource.hasDocument ? dbSource.publishedVersion : null;
  const snapshotAheadOfDb =
    Boolean(snap.ok && dbPublishedVersion !== null && snap.manifest.publishedVersion > dbPublishedVersion);

  let isSnapshotUpToDate = false;
  let sourceGeneratedValid = false;
  let sourceUpToDate = false;
  let sourceExportedVersion: number | null = null;
  let sourceIssue: string | null = null;
  let mediaMissingIds = snap.ok ? snap.manifest.mediaMissingIds : [];
  let mediaVerifiedCount = snap.ok ? snap.manifest.mediaVerifiedCount : 0;
  let mediaSyncStatus: CmsSyncReport["mediaSyncStatus"] = snap.ok
    ? snap.manifest.mediaSyncStatus
    : "missing";

  if (snap.ok && dbSource.hasDocument && dbSource.content) {
    const dbContentChecksum = computeCanonicalSha256(dbSource.content);
    const dbPagesChecksum = computeCanonicalSha256(
      sortPagesCanonical(dbSource.pages.filter((p) => p.status === "published"))
    );
    const verify = verifyExportedSnapshotIntegrity({
      publishedVersion: dbSource.publishedVersion,
      content: dbSource.content,
      pages: dbSource.pages,
      existingAssetIds: dbSource.assetIds,
    });
    const sourceCheck = verifyGeneratedContentIntegrity({
      publishedVersion: dbSource.publishedVersion,
      contentChecksum: dbContentChecksum,
      pagesChecksum: dbPagesChecksum,
    });
    sourceGeneratedValid = verifyGeneratedContentIntegrity().ok;
    sourceUpToDate = sourceCheck.ok;
    sourceExportedVersion = sourceCheck.metadata?.publishedVersion ?? null;
    if (!sourceCheck.ok) {
      sourceIssue = sourceCheck.issues[0] ?? "Generated content source files are out of sync.";
    }
    mediaMissingIds = verify.missingMediaIds;
    const referencedTotal = collectReferencedMediaIds(
      snap.payload.content,
      snap.payload.pages
    ).length;
    mediaVerifiedCount = Math.max(0, referencedTotal - mediaMissingIds.length);
    mediaSyncStatus =
      mediaMissingIds.length === 0 ? "synced" : mediaVerifiedCount > 0 ? "partial" : "missing";
    isSnapshotUpToDate =
      verify.ok &&
      sourceCheck.ok &&
      snap.manifest.publishedVersion === dbSource.publishedVersion &&
      snap.manifest.contentChecksum === dbContentChecksum &&
      snap.manifest.pagesChecksum === dbPagesChecksum;
  } else {
    const fallbackSourceCheck = verifyGeneratedContentIntegrity();
    sourceGeneratedValid = fallbackSourceCheck.ok;
    sourceUpToDate = false;
    sourceExportedVersion = fallbackSourceCheck.metadata?.publishedVersion ?? null;
    if (dbSource.hasDocument) {
      sourceIssue = fallbackSourceCheck.issues[0] ?? "Generated content source files are out of sync.";
    }
    if (snap.ok && !dbSource.hasDocument) {
      isSnapshotUpToDate = false;
    }
  }

  const readOnly = isReadOnlyRuntime();
  if (readOnly && dbSource.hasDocument && dbSource.content) {
    const publishedPages = sortPagesCanonical(dbSource.pages.filter((p) => p.status === "published"));
    const referenced = collectReferencedMediaIds(dbSource.content, publishedPages);
    mediaMissingIds = referenced.filter((id) => !dbSource.assetIds.has(id));
    mediaVerifiedCount = Math.max(0, referenced.length - mediaMissingIds.length);
    mediaSyncStatus =
      mediaMissingIds.length === 0 ? "synced" : mediaVerifiedCount > 0 ? "partial" : "missing";
  }

  const recordedFailure =
    rawManifest?.exportStatus === "failed"
      ? rawManifest.lastError
      : dbSource.syncRecord?.status === "failed" &&
          (dbPublishedVersion === null || dbSource.syncRecord.lastPublishedVersion >= dbPublishedVersion)
        ? dbSource.syncRecord.lastError
        : runtimeErr.version === dbPublishedVersion && runtimeErr.message
          ? runtimeErr.message
          : null;

  let status: CmsSyncStatusCode = "synced";
  if (recordedFailure || mediaMissingIds.length > 0 || (!readOnly && snapshotAheadOfDb)) {
    status = "sync_failed";
  } else if (readOnly && (!isSnapshotUpToDate || !sourceUpToDate)) {
    status = "readonly_skipped";
  } else if (!readOnly && (!isSnapshotUpToDate || !sourceUpToDate)) {
    status = "sync_pending";
  }

  const missingMediaError =
    mediaMissingIds.length > 0 ? `Missing referenced media assets: ${mediaMissingIds.join(", ")}` : null;

  return {
    status,
    readOnlyRuntime: readOnly,
    dbConfigured,
    dbAvailable: true,
    dbPublishedVersion,
    snapshotExists,
    snapshotValid,
    exportedVersion,
    lastExportedAt,
    contentChecksum,
    pagesChecksum,
    isSnapshotUpToDate,
    snapshotAheadOfDb,
    sourceGeneratedValid,
    sourceUpToDate,
    sourceExportedVersion,
    mediaVerifiedCount,
    mediaMissingCount: mediaMissingIds.length,
    mediaMissingIds,
    mediaSyncStatus,
    activeContentSource: dbSource.hasDocument
      ? "database"
      : snapshotValid
        ? "snapshot_fallback"
        : "initial_defaults",
    lastError:
      recordedFailure ??
      missingMediaError ??
      (readOnly
        ? null
        : snapshotAheadOfDb
          ? `Local snapshot v${exportedVersion} is newer than database v${dbPublishedVersion}.`
          : snap.ok
            ? sourceIssue
            : snap.error ?? sourceIssue ?? null),
  };
}
