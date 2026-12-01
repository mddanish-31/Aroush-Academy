import type { MetadataRoute } from "next";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms } from "@/lib/cms/publicContent";
import { getAbsoluteUrl } from "@/lib/siteUrl";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { site } = await getPublicCms();
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;

  return {
    rules: seo.robotsAllowIndexing === false
      ? { userAgent: "*", disallow: "/" }
      : {
          userAgent: "*",
          allow: "/",
          disallow:
            seo.disallowPaths && seo.disallowPaths.length > 0
              ? seo.disallowPaths
              : DEFAULT_SEO_CONFIG.disallowPaths,
        },
    sitemap: getAbsoluteUrl("/sitemap.xml"),
  };
}
