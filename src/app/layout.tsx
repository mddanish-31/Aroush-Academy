import type { Metadata, Viewport } from "next";
import { Besley, Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { PublicSiteFrame } from "@/components/common/PublicSiteFrame";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms } from "@/lib/cms/publicContent";
import { buildThemeStyle } from "@/lib/cms/themeVars";
import {
  buildOrganizationAndWebsiteJsonLd,
  resolveAbsoluteSeoUrl,
  resolveCanonicalBaseUrl,
  resolvePublicRobots,
  serializeJsonLd,
} from "@/lib/seo";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["opsz"],
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const besley = Besley({
  subsets: ["latin"],
  variable: "--font-footer-wordmark",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { site, hero, media } = await getPublicCms();
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const siteName = site.siteName || "ArousH Academy";
  const title = seo.defaultTitle || siteName;
  const description = seo.defaultDescription || hero.subheadline;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const ogImage = resolveAbsoluteSeoUrl(seo.ogImageUrl || media.og.url, baseUrl);

  return {
    metadataBase: new URL(baseUrl),
    applicationName: siteName,
    title: {
      default: title,
      template: seo.titleTemplate || `%s | ${siteName}`,
    },
    description,
    icons: site.faviconUrl
      ? {
          icon: [
            { url: site.faviconUrl },
            { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
            { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
          ],
          apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
        }
      : {
          icon: [
            { url: "/icon.svg", type: "image/svg+xml" },
            { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
            { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
          ],
          apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
        },
    robots: resolvePublicRobots(seo.robotsAllowIndexing !== false),
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName,
      title,
      description,
      images: [
        {
          url: ogImage,
          width: media.og.width,
          height: media.og.height,
          alt: media.og.alt || siteName,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#A0523D",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cms = await getPublicCms();
  const { site } = cms;
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const fontClasses = `${fraunces.variable} ${manrope.variable} ${besley.variable}`;
  const themeStyle = buildThemeStyle(site.design);
  const jsonLd = serializeJsonLd(buildOrganizationAndWebsiteJsonLd(cms, baseUrl));

  return (
    <html lang="en-IN" className={fontClasses} style={themeStyle}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
        <noscript>
          <style>{`.reveal-item { opacity: 1 !important; transform: none !important; }`}</style>
        </noscript>
      </head>
      <body>
        <AuthProvider>
          <PublicSiteFrame
            initialCms={cms}
            enableDemoSync={!isServerAuthMode()}
          >
            {children}
          </PublicSiteFrame>
        </AuthProvider>
      </body>
    </html>
  );
}
