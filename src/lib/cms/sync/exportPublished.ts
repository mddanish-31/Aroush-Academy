import type { CmsPageData } from "@/content/types";
import { hydrateCmsContent, validateCmsContent } from "../content";
import {
  collectReferencedMediaIds,
  hasLocalMediaAsset,
  persistLocalMediaAsset,
} from "./mediaSync";
import {
  computeCanonicalSha256,
  isReadOnlyFsError,
  isReadOnlyRuntime,
  readValidatedSnapshot,
  sortPagesCanonical,
  updateManifestFailureState,
  writeSnapshotFiles,
} from "./snapshot";
import {
  CMS_SNAPSHOT_SCHEMA_VERSION,
  type CmsSyncManifest,
  type PublishedSnapshotPayload,
} from "./types";
import { verifyGeneratedContentIntegrity, writeGeneratedContentFiles } from "./sourceExport";

const LOCK_KEY = "__aroushCmsExportLock";

async function withExportLock<T>(task: () => Promise<T>): Promise<T> {
  const holder = globalThis as Record<string, unknown>;
  const previous = holder[LOCK_KEY] instanceof Promise ? (holder[LOCK_KEY] as Promise<unknown>) : Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  holder[LOCK_KEY] = previous.then(() => gate, () => gate);
  await previous.catch(() => {});
  try {
    return await task();
  } finally {
    release();
  }
}

export function sanitizeSyncError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "Unknown synchronization error");
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DATABASE_URL]")
    .replace(/[A-Za-z]:\\[^\s"'`]+/g, "[PATH]")
    .replace(/\/(?:Users|home|var|tmp|private|etc|opt)\/[^\s"'`]+/g, "[PATH]")
    .slice(0, 240);
}

export interface MediaAssetBinaryInput {
  id: string;
  filename: string;
  alt: string;
  caption: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  folder: string;
  buffer: Buffer;
}

export type ExportSnapshotResult =
  | {
      ok: true;
      written: boolean;
      skippedReadOnly?: boolean;
      manifest: CmsSyncManifest;
      payload: PublishedSnapshotPayload;
    }
  | {
      ok: false;
      reason: "invalid_content" | "stale_version" | "write_failed";
      error: string;
      manifest: CmsSyncManifest | null;
    };

export async function exportPublishedSnapshot(input: {
  content: unknown;
  pages: CmsPageData[];
  publishedVersion: number;
  mediaAssets?: MediaAssetBinaryInput[];
  existingAssetIds?: Set<string>;
  force?: boolean;
}): Promise<ExportSnapshotResult> {
  return withExportLock(async () => {
    if (!Number.isInteger(input.publishedVersion) || input.publishedVersion < 1) {
      return {
        ok: false,
        reason: "invalid_content",
        error: "Published CMS version must be a positive integer.",
        manifest: null,
      };
    }

    const hydrated = hydrateCmsContent(input.content);
    if (!validateCmsContent(hydrated)) {
      return {
        ok: false,
        reason: "invalid_content",
        error: "Published CMS content failed validation and was not exported.",
        manifest: null,
      };
    }

    const publishedPages = sortPagesCanonical(
      input.pages.filter((page) => page && page.status === "published")
    );

    if (isReadOnlyRuntime()) {
      const contentChecksum = computeCanonicalSha256(hydrated);
      const pagesChecksum = computeCanonicalSha256(publishedPages);
      const referencedIds = collectReferencedMediaIds(hydrated, publishedPages);
      const existingIds = input.existingAssetIds ?? new Set<string>();
      const mediaMissingIds = referencedIds.filter((id) => !existingIds.has(id) && !hasLocalMediaAsset(id));
      const mediaVerifiedCount = referencedIds.length - mediaMissingIds.length;
      const mediaSyncStatus: CmsSyncManifest["mediaSyncStatus"] =
        mediaMissingIds.length === 0 ? "synced" : mediaVerifiedCount > 0 ? "partial" : "missing";
      const exportedAt = new Date().toISOString();
      const manifest: CmsSyncManifest = {
        schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
        publishedVersion: input.publishedVersion,
        exportedAt,
        contentChecksum,
        pagesChecksum,
        pagesCount: publishedPages.length,
        mediaCount: referencedIds.length,
        mediaVerifiedCount,
        mediaMissingIds,
        mediaSyncStatus,
        exportStatus: mediaMissingIds.length > 0 ? "failed" : "synced",
        lastError: mediaMissingIds.length > 0 ? `Missing referenced media: ${mediaMissingIds.join(", ")}` : null,
      };
      const payload: PublishedSnapshotPayload = {
        schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
        publishedVersion: input.publishedVersion,
        exportedAt,
        contentChecksum,
        pagesChecksum,
        content: hydrated,
        pages: publishedPages,
      };
      return { ok: true, written: false, skippedReadOnly: true, manifest, payload };
    }

    const existing = readValidatedSnapshot();
    if (existing.ok && existing.manifest.publishedVersion > input.publishedVersion && !input.force) {
      return {
        ok: false,
        reason: "stale_version",
        error: `Refused stale export v${input.publishedVersion}; existing snapshot is newer at v${existing.manifest.publishedVersion}.`,
        manifest: existing.manifest,
      };
    }

    try {
      const mirroredIds = new Set<string>(
        input.existingAssetIds ? Array.from(input.existingAssetIds).map((id) => id.toLowerCase()) : []
      );
      for (const asset of input.mediaAssets ?? []) {
        if (process.env.NODE_ENV !== "production" && process.env.CMS_SIMULATE_EXPORT_FAILURE === "1") {
          throw new Error("Simulated snapshot export failure.");
        }
        persistLocalMediaAsset(asset);
        mirroredIds.add(asset.id.toLowerCase());
      }

      const referencedIds = collectReferencedMediaIds(hydrated, publishedPages);
      const mediaMissingIds: string[] = [];
      for (const id of referencedIds) {
        if (!hasLocalMediaAsset(id) && !mirroredIds.has(id)) {
          mediaMissingIds.push(id);
        }
      }
      const mediaVerifiedCount = referencedIds.length - mediaMissingIds.length;
      const mediaSyncStatus: CmsSyncManifest["mediaSyncStatus"] =
        mediaMissingIds.length === 0 ? "synced" : mediaVerifiedCount > 0 ? "partial" : "missing";

      const contentChecksum = computeCanonicalSha256(hydrated);
      const pagesChecksum = computeCanonicalSha256(publishedPages);
      const existingSource = verifyGeneratedContentIntegrity({
        publishedVersion: input.publishedVersion,
        contentChecksum,
        pagesChecksum,
      });

      if (
        !input.force &&
        existing.ok &&
        existingSource.ok &&
        existing.manifest.publishedVersion === input.publishedVersion &&
        existing.manifest.contentChecksum === contentChecksum &&
        existing.manifest.pagesChecksum === pagesChecksum &&
        existing.manifest.mediaSyncStatus === mediaSyncStatus &&
        existing.manifest.exportStatus === "synced" &&
        JSON.stringify(existing.manifest.mediaMissingIds) === JSON.stringify(mediaMissingIds)
      ) {
        return {
          ok: true,
          written: false,
          manifest: existing.manifest,
          payload: existing.payload,
        };
      }

      const exportedAt = new Date().toISOString();
      const payload: PublishedSnapshotPayload = {
        schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
        publishedVersion: input.publishedVersion,
        exportedAt,
        contentChecksum,
        pagesChecksum,
        content: hydrated,
        pages: publishedPages,
      };

      const manifest: CmsSyncManifest = {
        schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
        publishedVersion: input.publishedVersion,
        exportedAt,
        contentChecksum,
        pagesChecksum,
        pagesCount: publishedPages.length,
        mediaCount: referencedIds.length,
        mediaVerifiedCount,
        mediaMissingIds,
        mediaSyncStatus,
        exportStatus: mediaMissingIds.length > 0 ? "failed" : "synced",
        lastError: mediaMissingIds.length > 0 ? `Missing referenced media: ${mediaMissingIds.join(", ")}` : null,
      };

      writeSnapshotFiles(payload, manifest);
      writeGeneratedContentFiles({
        content: hydrated,
        pages: publishedPages,
        publishedVersion: input.publishedVersion,
        exportedAt,
        contentChecksum,
        pagesChecksum,
      });
      return { ok: true, written: true, manifest, payload };
    } catch (error) {
      if (isReadOnlyFsError(error)) {
        const msg = "Filesystem is read-only; snapshot export could not be written.";
        console.error("[cms/sync] read_only_fs_export_failure", msg);
        return {
          ok: false,
          reason: "write_failed",
          error: msg,
          manifest: existing.ok ? existing.manifest : null,
        };
      }
      const sanitized = sanitizeSyncError(error);
      try {
        updateManifestFailureState(sanitized);
      } catch (manifestErr) {
        console.warn("[cms/sync] failed to update failure manifest", manifestErr instanceof Error ? manifestErr.name : "write_error");
      }
      return {
        ok: false,
        reason: "write_failed",
        error: sanitized,
        manifest: existing.ok ? existing.manifest : null,
      };
    }
  });
}

export function verifyExportedSnapshotIntegrity(dbState?: {
  publishedVersion: number;
  content: unknown;
  pages: CmsPageData[];
  existingAssetIds?: Set<string>;
}): {
  ok: boolean;
  issues: string[];
  manifest: CmsSyncManifest | null;
  missingMediaIds: string[];
} {
  const snap = readValidatedSnapshot();
  if (!snap.ok) {
    return {
      ok: false,
      issues: [snap.error ?? (snap.reason === "missing" ? "Snapshot files are missing." : "Snapshot files failed integrity validation.")],
      manifest: snap.manifest,
      missingMediaIds: [],
    };
  }

  const issues: string[] = [];
  if (snap.manifest.exportStatus !== "synced") {
    issues.push(`Snapshot exportStatus is ${snap.manifest.exportStatus}${snap.manifest.lastError ? `: ${snap.manifest.lastError}` : ""}.`);
  }

  const referencedIds = collectReferencedMediaIds(snap.payload.content, snap.payload.pages);
  const missingMediaIds: string[] = [];
  for (const id of referencedIds) {
    const existsLocally = hasLocalMediaAsset(id);
    const existsInDb = Boolean(dbState?.existingAssetIds?.has(id));
    if (!existsLocally && !existsInDb) {
      missingMediaIds.push(id);
    } else if (!existsLocally && existsInDb) {
      issues.push(`Media asset ${id} exists in database but has not been mirrored locally yet.`);
    }
  }

  if (missingMediaIds.length > 0) {
    issues.push(`Missing referenced media asset(s): ${missingMediaIds.join(", ")}.`);
  }

  if (dbState) {
    const dbHydrated = hydrateCmsContent(dbState.content);
    const dbPages = sortPagesCanonical(dbState.pages.filter((p) => p.status === "published"));
    const dbContentChecksum = computeCanonicalSha256(dbHydrated);
    const dbPagesChecksum = computeCanonicalSha256(dbPages);

    if (snap.manifest.publishedVersion !== dbState.publishedVersion) {
      issues.push(
        `Version mismatch: database published v${dbState.publishedVersion} while snapshot is v${snap.manifest.publishedVersion}.`
      );
    }
    if (snap.manifest.contentChecksum !== dbContentChecksum) {
      issues.push("Snapshot content checksum does not match published database content.");
    }
    if (snap.manifest.pagesChecksum !== dbPagesChecksum) {
      issues.push("Snapshot pages checksum does not match published database pages.");
    }
  }

  const sourceCheck = verifyGeneratedContentIntegrity({
    publishedVersion: snap.manifest.publishedVersion,
    contentChecksum: snap.manifest.contentChecksum,
    pagesChecksum: snap.manifest.pagesChecksum,
  });
  for (const issue of sourceCheck.issues) {
    issues.push(issue);
  }

  return {
    ok: issues.length === 0,
    issues,
    manifest: snap.manifest,
    missingMediaIds,
  };
}
