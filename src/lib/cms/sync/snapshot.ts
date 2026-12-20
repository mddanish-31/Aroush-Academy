import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CmsPageData } from "@/content/types";
import { hydrateCmsContent, initialCmsContent, validateCmsContent, type CmsContent } from "../content";
import { DEFAULT_SYSTEM_PAGES } from "../defaults";
import { CMS_SNAPSHOT_SCHEMA_VERSION, type CmsSyncManifest, type PublishedSnapshotPayload } from "./types";

function getCustomSyncDir(): string | null {
  const configured = process.env.CMS_SYNC_DIR?.trim();
  return configured ? path.resolve(configured) : null;
}

export function isReadOnlyRuntime(): boolean {
  if (process.env.CMS_READONLY_FS === "1") return true;
  const isServerlessReadOnly = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const hasCustomWritableDirs =
    Boolean(process.env.CMS_SYNC_DIR?.trim()) && Boolean(process.env.CMS_CONTENT_GENERATED_DIR?.trim());
  return isServerlessReadOnly && !hasCustomWritableDirs;
}

export function isReadOnlyFsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
}

function snapshotFilePath(): string {
  const custom = getCustomSyncDir();
  if (custom) return path.join(custom, "published-content.json");
  return path.join(process.cwd(), "src", "generated", "cms", "published-content.json");
}

function manifestFilePath(): string {
  const custom = getCustomSyncDir();
  if (custom) return path.join(custom, "sync-manifest.json");
  return path.join(process.cwd(), "src", "generated", "cms", "sync-manifest.json");
}

export function canonicalSort(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalSort);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const next = (value as Record<string, unknown>)[key];
      if (next !== undefined) out[key] = canonicalSort(next);
    }
    return out;
  }
  return value;
}

export function sortPagesCanonical(pages: CmsPageData[]): CmsPageData[] {
  return [...pages].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function computeCanonicalSha256(value: unknown): string {
  const serialized = JSON.stringify(canonicalSort(value));
  return createHash("sha256").update(serialized).digest("hex");
}

export function writeFileAtomic(targetPath: string, text: string): void {
  if (process.env.NODE_ENV !== "production" && process.env.CMS_SIMULATE_EXPORT_FAILURE === "1") {
    throw new Error("Simulated snapshot export failure.");
  }
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    writeFileSync(tempPath, text, "utf8");
    renameSync(tempPath, targetPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function writeSnapshotFiles(payload: PublishedSnapshotPayload, manifest: CmsSyncManifest): void {
  writeFileAtomic(snapshotFilePath(), `${JSON.stringify(payload, null, 2)}\n`);
  writeFileAtomic(manifestFilePath(), `${JSON.stringify(manifest, null, 2)}\n`);
}

export function readRawSyncManifest(): CmsSyncManifest | null {
  const file = manifestFilePath();
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as CmsSyncManifest;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function updateManifestFailureState(message: string): void {
  const existing = readRawSyncManifest();
  const fallback: CmsSyncManifest = existing
    ? { ...existing, exportStatus: "failed", lastError: message }
    : {
        schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
        publishedVersion: 0,
        exportedAt: new Date().toISOString(),
        contentChecksum: "",
        pagesChecksum: "",
        pagesCount: 0,
        mediaCount: 0,
        mediaVerifiedCount: 0,
        mediaMissingIds: [],
        mediaSyncStatus: "synced",
        exportStatus: "failed",
        lastError: message,
      };
  writeFileAtomic(manifestFilePath(), `${JSON.stringify(fallback, null, 2)}\n`);
}

export function hasSnapshotFiles(): boolean {
  return existsSync(snapshotFilePath()) && existsSync(manifestFilePath());
}

export type SnapshotReadResult =
  | { ok: true; payload: PublishedSnapshotPayload; manifest: CmsSyncManifest }
  | { ok: false; reason: "missing" | "invalid"; manifest: CmsSyncManifest | null; error?: string };

export function readValidatedSnapshot(): SnapshotReadResult {
  const contentFile = snapshotFilePath();
  const manifest = readRawSyncManifest();
  if (!existsSync(contentFile) || !manifest) {
    return { ok: false, reason: "missing", manifest };
  }
  try {
    const parsed = JSON.parse(readFileSync(contentFile, "utf8")) as PublishedSnapshotPayload;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.schemaVersion !== CMS_SNAPSHOT_SCHEMA_VERSION ||
      manifest.schemaVersion !== CMS_SNAPSHOT_SCHEMA_VERSION ||
      !Number.isInteger(parsed.publishedVersion) ||
      parsed.publishedVersion < 1 ||
      !Array.isArray(parsed.pages)
    ) {
      return { ok: false, reason: "invalid", manifest, error: "Snapshot metadata is invalid." };
    }

    const hydrated = hydrateCmsContent(parsed.content);
    if (!validateCmsContent(hydrated)) {
      return { ok: false, reason: "invalid", manifest, error: "Snapshot content failed CMS validation." };
    }

    const pages = sortPagesCanonical(parsed.pages).filter((p) => p && typeof p.slug === "string");
    const expectedContentChecksum = computeCanonicalSha256(hydrated);
    const expectedPagesChecksum = computeCanonicalSha256(pages);

    if (
      parsed.contentChecksum !== expectedContentChecksum ||
      manifest.contentChecksum !== expectedContentChecksum ||
      parsed.pagesChecksum !== expectedPagesChecksum ||
      manifest.pagesChecksum !== expectedPagesChecksum
    ) {
      return { ok: false, reason: "invalid", manifest, error: "Snapshot checksum mismatch." };
    }

    if (parsed.publishedVersion !== manifest.publishedVersion) {
      return { ok: false, reason: "invalid", manifest, error: "Manifest and content version mismatch." };
    }

    return {
      ok: true,
      payload: {
        ...parsed,
        content: hydrated,
        pages,
      },
      manifest,
    };
  } catch {
    return { ok: false, reason: "invalid", manifest, error: "Snapshot files could not be parsed." };
  }
}

export function readFallbackCmsContent(): { content: CmsContent; source: "snapshot_fallback" | "initial_defaults" } {
  const snap = readValidatedSnapshot();
  if (snap.ok) {
    return { content: snap.payload.content, source: "snapshot_fallback" };
  }
  return { content: initialCmsContent, source: "initial_defaults" };
}

export function readFallbackCmsPages(): { pages: CmsPageData[]; source: "snapshot_fallback" | "initial_defaults" } {
  const snap = readValidatedSnapshot();
  if (snap.ok) {
    return { pages: snap.payload.pages.filter((p) => p.status === "published"), source: "snapshot_fallback" };
  }
  return { pages: DEFAULT_SYSTEM_PAGES, source: "initial_defaults" };
}
