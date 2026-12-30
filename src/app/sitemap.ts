import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPages } from "@/lib/cms/publicContent";
import {
  isPrivateRoutePath,
  isSiteIndexingEnabled,
  resolveAbsoluteSeoUrl,
  resolveCanonicalBaseUrl,
} from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [cms, pages] = await Promise.all([getPublicCms(), getPublicPages()]);
  const seo = cms.site.seo ?? DEFAULT_SEO_CONFIG;

  if (!isSiteIndexingEnabled() || seo.robotsAllowIndexing === false) {
    return [];
  }

  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const now = new Date();
  const staticPaths = new Set(["faq", "privacy", "terms"]);
  const pageBySlug = new Map(pages.map((p) => [p.slug, p]));

  const entries: MetadataRoute.Sitemap = [
    {
      url: resolveAbsoluteSeoUrl("/", baseUrl),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
  ];

  const staticSpecs: Array<{ slug: string; priority: number }> = [
    { slug: "faq", priority: 0.8 },
    { slug: "privacy", priority: 0.5 },
    { slug: "terms", priority: 0.5 },
  ];

  for (const spec of staticSpecs) {
    const page = pageBySlug.get(spec.slug);
    if (page && (page.status !== "published" || page.seo.noIndex)) continue;
    entries.push({
      url: resolveAbsoluteSeoUrl(`/${spec.slug}`, baseUrl),
      lastModified: now,
      changeFrequency: "monthly",
      priority: spec.priority,
    });
  }

  for (const page of pages) {
    if (page.status !== "published" || page.seo.noIndex) continue;
    if (staticPaths.has(page.slug)) continue;
    const path = `/${page.slug}`;
    if (isPrivateRoutePath(path)) continue;
    entries.push({
      url: resolveAbsoluteSeoUrl(path, baseUrl),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  return entries;
}
