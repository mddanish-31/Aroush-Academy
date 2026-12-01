import type { MetadataRoute } from "next";
import { getPublicPages } from "@/lib/cms/publicContent";
import { getAbsoluteUrl } from "@/lib/siteUrl";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages = await getPublicPages();
  const staticPaths = new Set(["faq", "privacy", "terms"]);

  const dynamicEntries: MetadataRoute.Sitemap = pages
    .filter((p) => p.status === "published" && !p.seo.noIndex && !staticPaths.has(p.slug))
    .map((p) => ({
      url: getAbsoluteUrl(`/${p.slug}`),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    }));

  return [
    {
      url: getAbsoluteUrl("/"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: getAbsoluteUrl("/faq"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: getAbsoluteUrl("/privacy"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: getAbsoluteUrl("/terms"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    ...dynamicEntries,
  ];
}
