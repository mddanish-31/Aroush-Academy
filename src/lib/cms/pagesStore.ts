import "server-only";
import { asc, eq } from "drizzle-orm";
import { cacheTag } from "next/cache";
import { audit_logs } from "@/db/schema/audit";
import { cms_pages } from "@/db/schema/cms";
import type { CmsPageData, CmsPageSeo, LegalSection } from "@/content/types";
import type { SessionUser } from "@/lib/auth/session";
import { initialCmsContent, validImageSource } from "./content";
import { mergeWithSystemPageDefaults, rowToCmsPage } from "./pagesMapper";
import { revalidatePublicSite, withTimeout } from "./store";
import { readFallbackCmsPages } from "./sync/snapshot";
import { syncPublishedFromDatabase, verifyDatabaseMediaReferences } from "./sync/syncService";

async function getDb() {
  const { db } = await import("@/db");
  return db;
}

const RESERVED_SLUGS = new Set([
  "api",
  "dashboard",
  "developer",
  "cms",
  "login",
  "register",
  "activate",
  "verify",
  "faq",
  "privacy",
  "terms",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
  "icon.svg",
  "apple-icon.png",
  "_next",
  "favicon.ico",
]);

export async function readPublishedPages(): Promise<CmsPageData[]> {
  "use cache";
  cacheTag("website-pages");
  if (!process.env.DATABASE_URL || process.env.NEXT_PHASE === "phase-production-build") {
    return readFallbackCmsPages().pages;
  }
  try {
    const db = await getDb();
    const rows = await withTimeout<(typeof cms_pages.$inferSelect)[] | null>(
      db.select().from(cms_pages).orderBy(asc(cms_pages.created_at)),
      7000,
      null
    );
    if (!rows) return readFallbackCmsPages().pages;
    return mergeWithSystemPageDefaults(rows).filter((p) => p.status === "published");
  } catch {
    return readFallbackCmsPages().pages;
  }
}

export async function readPublishedPageBySlug(slug: string): Promise<CmsPageData | null> {
  const pages = await readPublishedPages();
  return pages.find((p) => p.slug === slug) ?? null;
}

export async function readAllCmsPages(): Promise<CmsPageData[]> {
  const db = await getDb();
  const rows = await db.select().from(cms_pages).orderBy(asc(cms_pages.created_at));
  return mergeWithSystemPageDefaults(rows);
}

function validatePagePayload(input: Record<string, unknown>): { data?: Omit<CmsPageData, "id">; reason?: string } {
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const isSystem = Boolean(input.isSystem);
  const systemSlugs = new Set(["faq", "privacy", "terms"]);

  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return { reason: "Slug must be 2-80 lowercase letters, numbers, or hyphens." };
  if (isSystem && !systemSlugs.has(slug)) return { reason: "Invalid system page slug." };
  if (!isSystem && RESERVED_SLUGS.has(slug)) return { reason: "This slug is reserved by a system route." };

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < 2 || title.length > 200) return { reason: "Title must be 2-200 characters." };

  const eyebrow = typeof input.eyebrow === "string" ? input.eyebrow.trim().slice(0, 120) : "";
  const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 2000) : "";
  const lastUpdatedLabel = typeof input.lastUpdatedLabel === "string" ? input.lastUpdatedLabel.trim().slice(0, 80) : "";
  const status = input.status === "draft" && !systemSlugs.has(slug) ? "draft" : "published";
  const showInNav = Boolean(input.showInNav);
  const navGroupId = typeof input.navGroupId === "string" ? input.navGroupId.trim().slice(0, 60) : "about";

  const rawSections = Array.isArray(input.sections) ? input.sections : [];
  if (rawSections.length > 30) return { reason: "Too many sections on page." };

  const sections: LegalSection[] = rawSections.map((sec, index) => {
    const obj = (sec && typeof sec === "object" ? sec : {}) as Record<string, unknown>;
    const paragraphs = Array.isArray(obj.paragraphs)
      ? obj.paragraphs.filter((p): p is string => typeof p === "string").map((p) => p.slice(0, 4000))
      : [];
    const listItems = Array.isArray(obj.listItems)
      ? obj.listItems.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.slice(0, 500))
      : undefined;
    return {
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 80) : `section-${index + 1}`,
      heading: typeof obj.heading === "string" ? obj.heading.trim().slice(0, 200) : `Section ${index + 1}`,
      paragraphs,
      ...(listItems && listItems.length > 0 ? { listItems } : {}),
    };
  });

  const seoRaw = (input.seo && typeof input.seo === "object" ? input.seo : {}) as Record<string, unknown>;
  const ogImageUrl = typeof seoRaw.ogImageUrl === "string" ? seoRaw.ogImageUrl.trim().slice(0, 500) : "";
  if (ogImageUrl && !validImageSource(ogImageUrl)) {
    return { reason: "Invalid OG image URL." };
  }
  const seo: CmsPageSeo = {
    title: typeof seoRaw.title === "string" && seoRaw.title.trim() ? seoRaw.title.trim().slice(0, 160) : title,
    description: typeof seoRaw.description === "string" ? seoRaw.description.trim().slice(0, 320) : summary.slice(0, 320),
    ogImageUrl,
    noIndex: Boolean(seoRaw.noIndex),
  };

  return {
    data: {
      slug,
      title,
      eyebrow,
      summary,
      sections,
      seo,
      status,
      isSystem: systemSlugs.has(slug),
      showInNav,
      navGroupId,
      lastUpdatedLabel,
    },
  };
}

export async function upsertCmsPage(input: Record<string, unknown>, actor: SessionUser) {
  const checked = validatePagePayload(input);
  if (!checked.data) return { ok: false as const, error: checked.reason ?? "Invalid page payload." };
  const page = checked.data;

  if (page.status === "published") {
    const missingMedia = await verifyDatabaseMediaReferences(initialCmsContent, [page]);
    if (missingMedia.length > 0) {
      return { ok: false as const, error: `Referenced media asset is missing: ${missingMedia.join(", ")}` };
    }
  }

  const db = await getDb();
  const { saved, wasPublished } = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(cms_pages).where(eq(cms_pages.slug, page.slug)).for("update").limit(1);
    let row: typeof cms_pages.$inferSelect;
    if (existing) {
      const [updated] = await tx
        .update(cms_pages)
        .set({
          title: page.title,
          eyebrow: page.eyebrow,
          summary: page.summary,
          sections: page.sections,
          seo: page.seo,
          status: page.status,
          show_in_nav: page.showInNav,
          nav_group_id: page.navGroupId,
          last_updated_label: page.lastUpdatedLabel,
          updated_at: new Date(),
        })
        .where(eq(cms_pages.id, existing.id))
        .returning();
      row = updated;
    } else {
      const [inserted] = await tx
        .insert(cms_pages)
        .values({
          slug: page.slug,
          title: page.title,
          eyebrow: page.eyebrow,
          summary: page.summary,
          sections: page.sections,
          seo: page.seo,
          status: page.status,
          is_system: page.isSystem,
          show_in_nav: page.showInNav,
          nav_group_id: page.navGroupId,
          last_updated_label: page.lastUpdatedLabel,
        })
        .returning();
      row = inserted;
    }

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: existing ? "cms_page_updated" : "cms_page_created",
      action_type: existing ? "UPDATE" : "CREATE",
      category: "cms",
      target: `page:${page.slug}`,
      entity_type: "cms_page",
      entity_id: row.id,
      details: `Page /${page.slug} saved (${page.status})`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });

    return { saved: rowToCmsPage(row), wasPublished: existing?.status === "published" };
  });

  if (saved.status === "published" || wasPublished) {
    const sync = await syncPublishedFromDatabase({ actor, auditAction: "cms_page_sync" });
    revalidatePublicSite([`/${saved.slug}`]);
    return { ok: true as const, page: saved, sync };
  }
  return {
    ok: true as const,
    page: saved,
    sync: { ok: true, written: false, dbAvailable: true, publishedVersion: null, error: null },
  };
}

export async function deleteCmsPage(slug: string, actor: SessionUser) {
  const clean = slug.trim().toLowerCase();
  if (["faq", "privacy", "terms"].includes(clean)) {
    return { ok: false as const, status: 400, error: "System pages cannot be deleted." };
  }
  const db = await getDb();
  const [existing] = await db.select().from(cms_pages).where(eq(cms_pages.slug, clean)).limit(1);
  if (!existing) return { ok: false as const, status: 404, error: "Page not found." };
  if (existing.is_system) return { ok: false as const, status: 400, error: "System pages cannot be deleted." };

  await db.transaction(async (tx) => {
    await tx.delete(cms_pages).where(eq(cms_pages.id, existing.id));
    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "cms_page_deleted",
      action_type: "DELETE",
      category: "cms",
      target: `page:${clean}`,
      entity_type: "cms_page",
      entity_id: existing.id,
      details: `Deleted custom page /${clean}`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });
  });

  const sync = await syncPublishedFromDatabase({ actor, auditAction: "cms_page_sync" });
  revalidatePublicSite([`/${clean}`]);
  return { ok: true as const, sync };
}
