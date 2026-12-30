import type { MetadataRoute } from "next";
import { DEFAULT_DESIGN_TOKENS, DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms } from "@/lib/cms/publicContent";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { site } = await getPublicCms();
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const design = site.design ?? DEFAULT_DESIGN_TOKENS;
  const name = site.siteName || "ArousH Academy";

  return {
    name,
    short_name: name,
    description: seo.defaultDescription || DEFAULT_SEO_CONFIG.defaultDescription,
    start_url: "/",
    display: "standalone",
    background_color: design.limestoneLight || DEFAULT_DESIGN_TOKENS.limestoneLight,
    theme_color: design.brick || DEFAULT_DESIGN_TOKENS.brick,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
