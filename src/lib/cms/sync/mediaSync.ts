import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CmsPageData } from "@/content/types";
import type { CmsContent } from "../content";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256_RE = /^[0-9a-f]{64}$/i;
const MEDIA_URL_RE = /^\/api\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export interface LocalMediaRecord {
  id: string;
  sha256: string;
  filename: string;
  alt: string;
  caption: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  folder: string;
  updatedAt: string;
}

function getCustomMediaDir(): string | null {
  const configured = process.env.CMS_MEDIA_DIR?.trim();
  return configured ? path.resolve(configured) : null;
}

function ensureSafePublicBoundary(dir: string): void {
  const publicDir = path.join(process.cwd(), "public");
  if (dir === publicDir || dir.startsWith(publicDir + path.sep)) {
    throw new Error("cms_media_dir_invalid");
  }
}

function mediaAssetJsonPath(id: string): string | null {
  if (!UUID_RE.test(id)) return null;
  const safeId = id.toLowerCase();
  const custom = getCustomMediaDir();
  if (custom) {
    ensureSafePublicBoundary(custom);
    return path.join(custom, "assets", `${safeId}.json`);
  }
  return path.join(process.cwd(), ".aroush-cms-media", "assets", `${safeId}.json`);
}

function mediaObjectPath(sha256: string): string | null {
  if (!SHA256_RE.test(sha256)) return null;
  const safeHash = sha256.toLowerCase();
  const custom = getCustomMediaDir();
  if (custom) {
    ensureSafePublicBoundary(custom);
    return path.join(custom, "objects", `${safeHash}.bin`);
  }
  return path.join(process.cwd(), ".aroush-cms-media", "objects", `${safeHash}.bin`);
}

function mediaAssetsDir(): string {
  const custom = getCustomMediaDir();
  if (custom) {
    ensureSafePublicBoundary(custom);
    return path.join(custom, "assets");
  }
  return path.join(process.cwd(), ".aroush-cms-media", "assets");
}

function mediaObjectsDir(): string {
  const custom = getCustomMediaDir();
  if (custom) {
    ensureSafePublicBoundary(custom);
    return path.join(custom, "objects");
  }
  return path.join(process.cwd(), ".aroush-cms-media", "objects");
}

function atomicWrite(targetPath: string, data: Buffer | string): void {
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    writeFileSync(tempPath, data);
    renameSync(tempPath, targetPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function extractMediaUuidFromUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const match = MEDIA_URL_RE.exec(url.trim());
  return match ? match[1].toLowerCase() : null;
}

export function collectReferencedMediaIds(
  content: CmsContent,
  pages: Pick<CmsPageData, "seo">[] = []
): string[] {
  const ids = new Set<string>();
  const add = (value: string | null | undefined) => {
    const id = extractMediaUuidFromUrl(value);
    if (id) ids.add(id);
  };

  add(content.site.logoUrl);
  add(content.site.faviconUrl);
  add(content.site.seo?.ogImageUrl);
  add(content.site.footer?.illustrationUrl);
  add(content.landing.sectionHeaders?.about?.campusMediaUrl);

  for (const item of content.hero.gallery ?? []) add(item.url);
  for (const item of content.media.heroGallery ?? []) add(item.url);
  for (const item of content.media.campus ?? []) add(item.url);
  if (content.media.courses) {
    for (const item of Object.values(content.media.courses)) add(item.url);
  }
  add(content.media.og?.url);

  for (const course of content.landing.courses ?? []) add(course.mediaUrl);
  for (const member of content.landing.faculty ?? []) add(member.photoUrl);
  for (const page of pages) add(page.seo?.ogImageUrl);

  return Array.from(ids).sort();
}

export function persistLocalMediaAsset(input: {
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
}): LocalMediaRecord {
  const assetPath = mediaAssetJsonPath(input.id);
  if (!assetPath) throw new Error("invalid_media_id");

  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  const objectPath = mediaObjectPath(sha256);
  if (!objectPath) throw new Error("invalid_media_hash");

  mkdirSync(mediaAssetsDir(), { recursive: true });
  mkdirSync(mediaObjectsDir(), { recursive: true });

  if (!existsSync(objectPath)) {
    atomicWrite(objectPath, input.buffer);
  }

  const nextRecord: LocalMediaRecord = {
    id: input.id.toLowerCase(),
    sha256,
    filename: input.filename,
    alt: input.alt,
    caption: input.caption,
    mimeType: input.mimeType,
    byteSize: input.byteSize,
    width: input.width,
    height: input.height,
    folder: input.folder,
    updatedAt: new Date().toISOString(),
  };

  if (existsSync(assetPath)) {
    try {
      const existing = JSON.parse(readFileSync(assetPath, "utf8")) as Partial<LocalMediaRecord>;
      if (
        existing.sha256 === nextRecord.sha256 &&
        existing.filename === nextRecord.filename &&
        existing.alt === nextRecord.alt &&
        existing.caption === nextRecord.caption &&
        existing.mimeType === nextRecord.mimeType &&
        existing.folder === nextRecord.folder
      ) {
        return existing as LocalMediaRecord;
      }
    } catch {
    }
  }

  atomicWrite(assetPath, `${JSON.stringify(nextRecord, null, 2)}\n`);
  return nextRecord;
}

export function hasLocalMediaAsset(id: string): boolean {
  const assetPath = mediaAssetJsonPath(id);
  if (!assetPath || !existsSync(assetPath)) return false;
  try {
    const parsed = JSON.parse(readFileSync(assetPath, "utf8")) as Partial<LocalMediaRecord>;
    if (!parsed.sha256) return false;
    const objPath = mediaObjectPath(parsed.sha256);
    return Boolean(objPath && existsSync(objPath));
  } catch {
    return false;
  }
}

export function readLocalMediaAssetBinary(id: string): { mimeType: string; buffer: Buffer } | null {
  const assetPath = mediaAssetJsonPath(id);
  if (!assetPath || !existsSync(assetPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(assetPath, "utf8")) as Partial<LocalMediaRecord>;
    if (!parsed.sha256 || !parsed.mimeType) return null;
    const objPath = mediaObjectPath(parsed.sha256);
    if (!objPath || !existsSync(objPath)) return null;
    const buffer = readFileSync(objPath);
    if (buffer.byteLength === 0) return null;
    return { mimeType: parsed.mimeType, buffer };
  } catch {
    return null;
  }
}

export function countLocalMediaAssets(): number {
  const dir = mediaAssetsDir();
  if (!existsSync(dir)) return 0;
  try {
    return readdirSync(dir).filter((name) => name.endsWith(".json")).length;
  } catch {
    return 0;
  }
}

export function removeLocalMediaAsset(id: string): void {
  const assetPath = mediaAssetJsonPath(id);
  if (!assetPath || !existsSync(assetPath)) return;
  let hashToCheck: string | null = null;
  try {
    const parsed = JSON.parse(readFileSync(assetPath, "utf8")) as Partial<LocalMediaRecord>;
    hashToCheck = parsed.sha256 ?? null;
  } catch {
  }
  rmSync(assetPath, { force: true });

  if (!hashToCheck) return;
  const dir = mediaAssetsDir();
  let stillReferenced = false;
  if (existsSync(dir)) {
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const otherPath = mediaAssetJsonPath(file.slice(0, -5));
      if (!otherPath) continue;
      try {
        const rec = JSON.parse(readFileSync(otherPath, "utf8")) as Partial<LocalMediaRecord>;
        if (rec.sha256 === hashToCheck) {
          stillReferenced = true;
          break;
        }
      } catch {
      }
    }
  }
  if (!stillReferenced) {
    const objPath = mediaObjectPath(hashToCheck);
    if (objPath) rmSync(objPath, { force: true });
  }
}
