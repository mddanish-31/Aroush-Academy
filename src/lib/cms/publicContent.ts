import "server-only";
import type { CmsPageData } from "@/content/types";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { initialCmsContent, type CmsContent } from "./content";
import { DEFAULT_SYSTEM_PAGES } from "./defaults";
import { readPublishedPages } from "./pagesStore";
import { readPublishedCms } from "./store";

export async function getPublicCms(): Promise<CmsContent> {
  if (!isCmsDatabaseEnabled()) return initialCmsContent;
  return readPublishedCms();
}

export async function getPublicPages(): Promise<CmsPageData[]> {
  if (!isCmsDatabaseEnabled()) return DEFAULT_SYSTEM_PAGES;
  return readPublishedPages();
}

export async function getPublicPage(slug: string): Promise<CmsPageData | null> {
  const pages = await getPublicPages();
  return pages.find((p) => p.slug === slug) ?? null;
}
