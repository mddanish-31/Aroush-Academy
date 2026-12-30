import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { cacheTag, revalidatePath, revalidateTag } from "next/cache";
import { audit_logs } from "@/db/schema/audit";
import { cms_documents, cms_pages, cms_revisions } from "@/db/schema/cms";
import type { SessionUser } from "@/lib/auth/session";
import { hydrateCmsContent, initialCmsContent, validateCmsContent, type CmsContent } from "./content";
import { mergeWithSystemPageDefaults } from "./pagesMapper";
import { readFallbackCmsContent } from "./sync/snapshot";
import { syncPublishedFromDatabase, verifyDatabaseMediaReferences } from "./sync/syncService";

const key = "website";

async function getDb() {
  const { db } = await import("@/db");
  return db;
}

export class CmsError extends Error {
  constructor(
    public reason: "invalid_request" | "conflict" | "not_found" | "media_missing",
    public status: number,
    public detail?: string
  ) {
    super(detail ?? reason);
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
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
          resolve(fallback);
        }
      }
    );
  });
}

function audit(actor: SessionUser, action: string, version: number, actionType = "UPDATE", details?: string) {
  return {
    performed_by_id: actor.id,
    performed_by_name: actor.name,
    actor_role: actor.role,
    action,
    action_type: actionType,
    category: "cms",
    target: `cms:${key}`,
    entity_type: "cms_document",
    entity_id: key,
    details: details ?? `${action} version ${version}`,
    source_portal: actor.role === "academy-admin" ? "admin" : "developer",
  };
}

export function revalidatePublicSite(extraPaths: string[] = []) {
  revalidateTag("website-cms", { expire: 0 });
  revalidateTag("website-pages", { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/faq");
  revalidatePath("/privacy");
  revalidatePath("/terms");
  revalidatePath("/dashboard");
  revalidatePath("/cms");
  revalidatePath("/developer");
  revalidatePath("/developer/preview");
  revalidatePath("/login");
  revalidatePath("/register");
  revalidatePath("/activate");
  revalidatePath("/[slug]", "page");
  revalidatePath("/sitemap.xml");
  revalidatePath("/robots.txt");
  revalidatePath("/manifest.webmanifest");
  for (const path of extraPaths) {
    revalidatePath(path);
  }
}

export async function readPublishedCms(): Promise<CmsContent> {
  "use cache";
  cacheTag("website-cms");
  if (!process.env.DATABASE_URL || process.env.NEXT_PHASE === "phase-production-build") {
    return readFallbackCmsContent().content;
  }
  try {
    const db = await getDb();
    const rows = await withTimeout<{ published: unknown }[] | null>(
      db.select({ published: cms_documents.published }).from(cms_documents).where(eq(cms_documents.key, key)).limit(1),
      7000,
      null
    );
    if (!rows || rows.length === 0) return readFallbackCmsContent().content;
    const [document] = rows;
    const hydrated = hydrateCmsContent(document.published);
    if (!validateCmsContent(hydrated)) return readFallbackCmsContent().content;
    return hydrated;
  } catch {
    return readFallbackCmsContent().content;
  }
}

export async function readCmsEditor() {
  const db = await getDb();
  const [document] = await db.select().from(cms_documents).where(eq(cms_documents.key, key)).limit(1);
  const history = document
    ? await db
        .select({
          id: cms_revisions.id,
          version: cms_revisions.version,
          action: cms_revisions.action,
          createdAt: cms_revisions.created_at,
        })
        .from(cms_revisions)
        .where(eq(cms_revisions.document_key, key))
        .orderBy(desc(cms_revisions.created_at))
        .limit(40)
    : [];
  const draft = document ? hydrateCmsContent(document.draft) : initialCmsContent;
  const published = document ? hydrateCmsContent(document.published) : initialCmsContent;
  return {
    draft,
    published,
    version: document?.version ?? 0,
    publishedVersion: document?.published_version ?? 0,
    history,
  };
}

export async function saveCmsDraft(value: unknown, expectedVersion: unknown, actor: SessionUser) {
  const normalized = hydrateCmsContent(value);
  if (!validateCmsContent(normalized) || !Number.isInteger(expectedVersion) || Number(expectedVersion) < 0) {
    throw new CmsError("invalid_request", 400);
  }
  const version = Number(expectedVersion);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(cms_documents).where(eq(cms_documents.key, key)).for("update").limit(1);
    if ((!current && version !== 0) || (current && current.version !== version)) {
      throw new CmsError("conflict", 409);
    }
    const next = current ? version + 1 : 2;
    if (current) {
      await tx.update(cms_documents).set({ draft: normalized, version: next, updated_at: new Date() }).where(eq(cms_documents.key, key));
    } else {
      await tx.insert(cms_documents).values({
        key,
        draft: normalized,
        published: initialCmsContent,
        version: next,
        published_version: 1,
      });
    }
    await tx.insert(cms_revisions).values({
      document_key: key,
      version: next,
      action: "save",
      snapshot: normalized,
      performed_by_id: actor.id,
    });
    await tx.insert(audit_logs).values(audit(actor, "cms_draft_saved", next));
    return { version: next, publishedVersion: current?.published_version ?? 1, draft: normalized };
  });
}

export async function publishCms(expectedVersion: unknown, actor: SessionUser) {
  if (!Number.isInteger(expectedVersion) || Number(expectedVersion) < 1) {
    throw new CmsError("invalid_request", 400);
  }
  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(cms_documents).where(eq(cms_documents.key, key)).for("update").limit(1);
    if (!current) throw new CmsError("not_found", 404);
    if (current.version !== expectedVersion) throw new CmsError("conflict", 409);
    const hydrated = hydrateCmsContent(current.draft);
    if (!validateCmsContent(hydrated)) throw new CmsError("invalid_request", 400);
    const pageRows = await tx.select().from(cms_pages).orderBy(asc(cms_pages.created_at));
    const missingMedia = await verifyDatabaseMediaReferences(hydrated, mergeWithSystemPageDefaults(pageRows));
    if (missingMedia.length > 0) {
      throw new CmsError(
        "media_missing",
        400,
        `Referenced media asset is missing: ${missingMedia.join(", ")}`
      );
    }
    const next = current.version + 1;
    await tx
      .update(cms_documents)
      .set({ draft: hydrated, published: hydrated, version: next, published_version: next, updated_at: new Date() })
      .where(eq(cms_documents.key, key));
    await tx.insert(cms_revisions).values({
      document_key: key,
      version: next,
      action: "publish",
      snapshot: hydrated,
      performed_by_id: actor.id,
    });
    await tx.insert(audit_logs).values(audit(actor, "cms_published", next));
    return { version: next, publishedVersion: next, draft: hydrated };
  });
  const sync = await syncPublishedFromDatabase({ actor, auditAction: "cms_sync" });
  revalidatePublicSite();
  return { ...result, sync };
}

const REVISION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function rollbackCms(revisionId: unknown, expectedVersion: unknown, actor: SessionUser) {
  if (typeof revisionId !== "string" || !REVISION_UUID_RE.test(revisionId) || !Number.isInteger(expectedVersion)) {
    throw new CmsError("invalid_request", 400);
  }
  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(cms_documents).where(eq(cms_documents.key, key)).for("update").limit(1);
    if (!current) throw new CmsError("not_found", 404);
    if (current.version !== expectedVersion) throw new CmsError("conflict", 409);
    const [revision] = await tx.select().from(cms_revisions).where(eq(cms_revisions.id, revisionId)).limit(1);
    if (!revision || revision.document_key !== key) throw new CmsError("not_found", 404);
    const hydrated = hydrateCmsContent(revision.snapshot);
    if (!validateCmsContent(hydrated)) throw new CmsError("invalid_request", 400);
    const pageRows = await tx.select().from(cms_pages).orderBy(asc(cms_pages.created_at));
    const missingMedia = await verifyDatabaseMediaReferences(hydrated, mergeWithSystemPageDefaults(pageRows));
    if (missingMedia.length > 0) {
      throw new CmsError(
        "media_missing",
        400,
        `Referenced media asset is missing: ${missingMedia.join(", ")}`
      );
    }
    const next = current.version + 1;
    await tx
      .update(cms_documents)
      .set({ draft: hydrated, published: hydrated, version: next, published_version: next, updated_at: new Date() })
      .where(eq(cms_documents.key, key));
    await tx.insert(cms_revisions).values({
      document_key: key,
      version: next,
      action: "rollback",
      snapshot: hydrated,
      performed_by_id: actor.id,
    });
    await tx.insert(audit_logs).values(audit(actor, "cms_rolled_back", next));
    return { version: next, publishedVersion: next, draft: hydrated };
  });
  const sync = await syncPublishedFromDatabase({ actor, auditAction: "cms_sync" });
  revalidatePublicSite();
  return { ...result, sync };
}
