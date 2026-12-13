import "server-only";
import type { CmsPageData } from "@/content/types";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import type { CmsContent } from "./content";
import { readPublishedPages } from "./pagesStore";
import { readPublishedCms } from "./store";
import { readFallbackCmsContent, readFallbackCmsPages } from "./sync/snapshot";

export async function getPublicCms(): Promise<CmsContent> {
  if (!isCmsDatabaseEnabled()) return readFallbackCmsContent().content;
  return readPublishedCms();
}

export async function getPublicPages(): Promise<CmsPageData[]> {
  if (!isCmsDatabaseEnabled()) return readFallbackCmsPages().pages;
  return readPublishedPages();
}

export async function getPublicPage(slug: string): Promise<CmsPageData | null> {
  const pages = await getPublicPages();
  return pages.find((p) => p.slug === slug) ?? null;
}
