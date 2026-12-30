import "server-only";
import { desc, eq } from "drizzle-orm";
import { audit_logs } from "@/db/schema/audit";
import { cms_documents, cms_media_assets, cms_pages } from "@/db/schema/cms";
import type { SessionUser } from "@/lib/auth/session";
import { hydrateCmsContent } from "./content";
import { mergeWithSystemPageDefaults } from "./pagesMapper";
import { isReadOnlyRuntime, readValidatedSnapshot } from "./sync/snapshot";
import {
  collectReferencedMediaIds,
  persistLocalMediaAsset,
  readLocalMediaAssetBinary,
  removeLocalMediaAsset,
} from "./sync/mediaSync";

function canMirrorMediaLocally(): boolean {
  return !isReadOnlyRuntime() || Boolean(process.env.CMS_MEDIA_DIR?.trim());
}

async function getDb() {
  const { db } = await import("@/db");
  return db;
}

export const MAX_MEDIA_BYTES = 2 * 1024 * 1024;

export interface MediaAssetSummary {
  id: string;
  filename: string;
  url: string;
  alt: string;
  caption: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  folder: string;
  createdAt: string;
}

export function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return "image/gif";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) return "image/x-icon";
  return null;
}

function toSummary(row: {
  id: string;
  filename: string;
  alt: string;
  caption: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  folder: string;
  created_at: Date;
}): MediaAssetSummary {
  return {
    id: row.id,
    filename: row.filename,
    url: `/api/media/${row.id}`,
    alt: row.alt,
    caption: row.caption,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    folder: row.folder,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listMediaAssets(): Promise<MediaAssetSummary[]> {
  const db = await getDb();
  const rows = await db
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
      created_at: cms_media_assets.created_at,
    })
    .from(cms_media_assets)
    .orderBy(desc(cms_media_assets.created_at))
    .limit(200);
  return rows.map(toSummary);
}

export async function uploadMediaAsset(
  buffer: Buffer,
  meta: { filename: string; alt?: string; caption?: string; folder?: string; width?: number; height?: number },
  actor: SessionUser
) {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_BYTES) {
    return { ok: false as const, error: "File size must be between 1 byte and 2 MB." };
  }
  const detectedMime = detectImageMime(buffer);
  if (!detectedMime) {
    return { ok: false as const, error: "Unsupported image format. Upload PNG, JPEG, WEBP, GIF, or ICO." };
  }

  const cleanFilename = meta.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200) || "image";
  const folder = ["hero", "campus", "courses", "faculty", "branding", "general"].includes(meta.folder ?? "")
    ? (meta.folder as string)
    : "general";
  const width = Number.isInteger(meta.width) && (meta.width ?? 0) > 0 && (meta.width ?? 0) <= 6000 ? Number(meta.width) : 1200;
  const height = Number.isInteger(meta.height) && (meta.height ?? 0) > 0 && (meta.height ?? 0) <= 6000 ? Number(meta.height) : 800;

  const db = await getDb();
  const asset = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(cms_media_assets)
      .values({
        filename: cleanFilename,
        alt: (meta.alt ?? cleanFilename).trim().slice(0, 400),
        caption: (meta.caption ?? "").trim().slice(0, 400),
        mime_type: detectedMime,
        byte_size: buffer.byteLength,
        width,
        height,
        folder,
        data_base64: buffer.toString("base64"),
        uploaded_by_id: actor.id,
      })
      .returning();

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "cms_media_uploaded",
      action_type: "CREATE",
      category: "cms",
      target: `media:${inserted.id}`,
      entity_type: "cms_media_asset",
      entity_id: inserted.id,
      details: `Uploaded ${cleanFilename} (${detectedMime}, ${buffer.byteLength} bytes)`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });

    return toSummary(inserted);
  });

  if (canMirrorMediaLocally()) {
    try {
      persistLocalMediaAsset({
        id: asset.id,
        filename: asset.filename,
        alt: asset.alt,
        caption: asset.caption,
        mimeType: asset.mimeType,
        byteSize: asset.byteSize,
        width: asset.width,
        height: asset.height,
        folder: asset.folder,
        buffer,
      });
    } catch (error) {
      console.warn("[cms/media] local_mirror_failed", error instanceof Error ? error.name : "fs_error");
    }
  }

  return { ok: true as const, asset };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateMediaAssetMeta(
  id: string,
  meta: { alt?: string; caption?: string; folder?: string },
  actor: SessionUser
) {
  if (!UUID_REGEX.test(id)) return { ok: false as const, error: "Invalid asset id." };
  const db = await getDb();
  const [existing] = await db
    .select({
      id: cms_media_assets.id,
      filename: cms_media_assets.filename,
      alt: cms_media_assets.alt,
      caption: cms_media_assets.caption,
      folder: cms_media_assets.folder,
    })
    .from(cms_media_assets)
    .where(eq(cms_media_assets.id, id))
    .limit(1);
  if (!existing) return { ok: false as const, error: "Asset not found." };

  const folder =
    meta.folder && ["hero", "campus", "courses", "faculty", "branding", "general"].includes(meta.folder)
      ? meta.folder
      : existing.folder;

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(cms_media_assets)
      .set({
        alt: typeof meta.alt === "string" ? meta.alt.trim().slice(0, 400) : existing.alt,
        caption: typeof meta.caption === "string" ? meta.caption.trim().slice(0, 400) : existing.caption,
        folder,
      })
      .where(eq(cms_media_assets.id, id))
      .returning({
        id: cms_media_assets.id,
        filename: cms_media_assets.filename,
        alt: cms_media_assets.alt,
        caption: cms_media_assets.caption,
        mime_type: cms_media_assets.mime_type,
        byte_size: cms_media_assets.byte_size,
        width: cms_media_assets.width,
        height: cms_media_assets.height,
        folder: cms_media_assets.folder,
        created_at: cms_media_assets.created_at,
      });

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "cms_media_updated",
      action_type: "UPDATE",
      category: "cms",
      target: `media:${id}`,
      entity_type: "cms_media_asset",
      entity_id: id,
      details: `Updated metadata for ${existing.filename}`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });

    return row;
  });

  if (canMirrorMediaLocally()) {
    try {
      const existingLocal = readLocalMediaAssetBinary(id);
      if (existingLocal) {
        persistLocalMediaAsset({
          id: updated.id,
          filename: updated.filename,
          alt: updated.alt,
          caption: updated.caption,
          mimeType: updated.mime_type,
          byteSize: updated.byte_size,
          width: updated.width,
          height: updated.height,
          folder: updated.folder,
          buffer: existingLocal.buffer,
        });
      }
    } catch (error) {
      console.warn("[cms/media] local_meta_mirror_failed", error instanceof Error ? error.name : "fs_error");
    }
  }

  return { ok: true as const, asset: toSummary(updated) };
}

export async function deleteMediaAsset(
  id: string,
  actor: SessionUser,
  options?: { checkReferences?: boolean }
) {
  if (!UUID_REGEX.test(id)) return { ok: false as const, status: 400, error: "Invalid asset id." };
  const db = await getDb();
  const [existing] = await db
    .select({ id: cms_media_assets.id, filename: cms_media_assets.filename })
    .from(cms_media_assets)
    .where(eq(cms_media_assets.id, id))
    .limit(1);
  if (!existing) return { ok: false as const, status: 404, error: "Asset not found." };

  if (options?.checkReferences) {
    const targetId = id.toLowerCase();
    const [[docRow], pageRows] = await Promise.all([
      db
        .select({ draft: cms_documents.draft, published: cms_documents.published })
        .from(cms_documents)
        .where(eq(cms_documents.key, "website"))
        .limit(1),
      db.select({ slug: cms_pages.slug, status: cms_pages.status, seo: cms_pages.seo }).from(cms_pages),
    ]);
    const allPages = mergeWithSystemPageDefaults(pageRows as never[]);
    const inPublished = docRow
      ? collectReferencedMediaIds(hydrateCmsContent(docRow.published), allPages).includes(targetId)
      : false;
    const inDraft = docRow
      ? collectReferencedMediaIds(hydrateCmsContent(docRow.draft), allPages).includes(targetId)
      : false;
    if (inPublished || inDraft) {
      return {
        ok: false as const,
        status: 409,
        error: "This image is currently referenced by published or draft CMS content. Remove its references before deleting it.",
      };
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(cms_media_assets).where(eq(cms_media_assets.id, id));
    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "cms_media_deleted",
      action_type: "DELETE",
      category: "cms",
      target: `media:${id}`,
      entity_type: "cms_media_asset",
      entity_id: id,
      details: `Deleted media ${existing.filename}`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });
  });

  if (canMirrorMediaLocally()) {
    try {
      removeLocalMediaAsset(id);
    } catch (error) {
      console.warn("[cms/media] local_delete_failed", error instanceof Error ? error.name : "fs_error");
    }
  }

  return { ok: true as const };
}

async function isMediaAssetPublished(id: string, db: Awaited<ReturnType<typeof getDb>>): Promise<boolean> {
  const [[docRow], pageRows] = await Promise.all([
    db.select({ published: cms_documents.published }).from(cms_documents).where(eq(cms_documents.key, "website")).limit(1),
    db.select({ slug: cms_pages.slug, status: cms_pages.status, seo: cms_pages.seo }).from(cms_pages).where(eq(cms_pages.status, "published")),
  ]);
  const publishedContent = hydrateCmsContent(docRow?.published ?? {});
  const publishedPages = mergeWithSystemPageDefaults(pageRows as never[]).filter((p) => p.status === "published");
  const referenced = new Set(collectReferencedMediaIds(publishedContent, publishedPages));
  return referenced.has(id.toLowerCase());
}

export async function getMediaAssetBinary(
  id: string
): Promise<{ mimeType: string; buffer: Buffer; visibility: "published" | "draft" } | null> {
  if (!UUID_REGEX.test(id)) return null;
  if (!process.env.DATABASE_URL?.trim()) {
    if (process.env.NODE_ENV === "production") return null;
    const snap = readValidatedSnapshot();
    if (!snap.ok) return null;
    const referenced = new Set(collectReferencedMediaIds(snap.payload.content, snap.payload.pages));
    if (!referenced.has(id.toLowerCase())) return null;
    const local = readLocalMediaAssetBinary(id);
    return local ? { ...local, visibility: "published" } : null;
  }
  try {
    const db = await getDb();
    const [row] = await db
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
      .where(eq(cms_media_assets.id, id))
      .limit(1);
    if (!row) {
      if (canMirrorMediaLocally()) {
        try {
          removeLocalMediaAsset(id);
        } catch (error) {
          console.warn("[cms/media] local_purge_deleted_failed", error instanceof Error ? error.name : "fs_error");
        }
      }
      return null;
    }
    const published = await isMediaAssetPublished(id, db);
    const buffer = Buffer.from(row.data_base64, "base64");
    if (canMirrorMediaLocally()) {
      try {
        persistLocalMediaAsset({
          id: row.id,
          filename: row.filename,
          alt: row.alt,
          caption: row.caption,
          mimeType: row.mime_type,
          byteSize: row.byte_size,
          width: row.width,
          height: row.height,
          folder: row.folder,
          buffer,
        });
      } catch (error) {
        console.warn("[cms/media] local_mirror_failed", error instanceof Error ? error.name : "fs_error");
      }
    }
    return {
      mimeType: row.mime_type,
      buffer,
      visibility: published ? "published" : "draft",
    };
  } catch (error) {
    console.warn("[cms/media] db_read_failed", error instanceof Error ? error.name : "db_error");
    const snap = readValidatedSnapshot();
    if (snap.ok) {
      const referenced = new Set(collectReferencedMediaIds(snap.payload.content, snap.payload.pages));
      if (referenced.has(id.toLowerCase())) {
        const local = readLocalMediaAssetBinary(id);
        if (local) return { ...local, visibility: "published" };
      }
    }
    throw error;
  }
}
