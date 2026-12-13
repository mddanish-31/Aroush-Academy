import type { CmsPageData, CmsPageSeo, LegalSection } from "@/content/types";
import type { cms_pages } from "@/db/schema/cms";
import { DEFAULT_SYSTEM_PAGES } from "./defaults";

export function rowToCmsPage(row: typeof cms_pages.$inferSelect): CmsPageData {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    eyebrow: row.eyebrow,
    summary: row.summary,
    sections: Array.isArray(row.sections) ? (row.sections as LegalSection[]) : [],
    seo: (row.seo && typeof row.seo === "object"
      ? row.seo
      : { title: row.title, description: row.summary }) as CmsPageSeo,
    status: row.status === "draft" ? "draft" : "published",
    isSystem: row.is_system,
    showInNav: row.show_in_nav,
    navGroupId: row.nav_group_id,
    lastUpdatedLabel: row.last_updated_label,
  };
}

export function mergeWithSystemPageDefaults(
  rows: (typeof cms_pages.$inferSelect)[]
): CmsPageData[] {
  const bySlug = new Map<string, CmsPageData>();
  for (const sys of DEFAULT_SYSTEM_PAGES) {
    bySlug.set(sys.slug, structuredClone(sys));
  }
  for (const row of rows) {
    bySlug.set(row.slug, rowToCmsPage(row));
  }
  return Array.from(bySlug.values());
}
