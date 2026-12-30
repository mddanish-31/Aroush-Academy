import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms } from "@/lib/cms/publicContent";
import {
  isSiteIndexingEnabled,
  mergeDisallowedPaths,
  resolveAbsoluteSeoUrl,
  resolveCanonicalBaseUrl,
} from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const { site } = await getPublicCms();
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const indexingEnabled = isSiteIndexingEnabled() && seo.robotsAllowIndexing !== false;

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: mergeDisallowedPaths(seo.disallowPaths),
    },
    ...(indexingEnabled ? { sitemap: resolveAbsoluteSeoUrl("/sitemap.xml", baseUrl) } : {}),
  };
}
