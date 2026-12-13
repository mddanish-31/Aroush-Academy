import type { Metadata, Viewport } from "next";
import { Besley, Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { PublicSiteFrame } from "@/components/common/PublicSiteFrame";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms } from "@/lib/cms/publicContent";
import { buildThemeStyle } from "@/lib/cms/themeVars";
import { MotionProvider } from "@/lib/motion/MotionProvider";
import { SITE_URL } from "@/lib/siteUrl";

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
  const title = seo.defaultTitle || site.siteName;
  const description = seo.defaultDescription || hero.subheadline;
  const ogImage = seo.ogImageUrl || media.og.url;
  const baseStr =
    seo.canonicalBaseUrl && /^https?:\/\//i.test(seo.canonicalBaseUrl)
      ? seo.canonicalBaseUrl
      : SITE_URL;

  return {
    metadataBase: new URL(baseStr),
    title: {
      default: title,
      template: seo.titleTemplate || `%s | ${site.siteName}`,
    },
    description,
    keywords: seo.keywords || undefined,
    alternates: { canonical: "/" },
    icons: site.faviconUrl ? { icon: site.faviconUrl } : undefined,
    robots:
      seo.robotsAllowIndexing === false
        ? { index: false, follow: false }
        : undefined,
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: "/",
      siteName: site.siteName,
      title,
      description,
      images: [
        {
          url: ogImage,
          width: media.og.width,
          height: media.og.height,
          alt: media.og.alt,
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
  themeColor: "#F6F2EA",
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
  const fontClasses = `${fraunces.variable} ${manrope.variable} ${besley.variable}`;
  const themeStyle = buildThemeStyle(site.design);

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: site.general?.legalName || site.siteName,
    url: SITE_URL,
    telephone: site.phone,
    email: site.email,
    address: site.address,
  }).replaceAll("<", "\\u003c");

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
        <MotionProvider>
          <AuthProvider>
            <PublicSiteFrame
              initialCms={cms}
              enableDemoSync={!isServerAuthMode()}
            >
              {children}
            </PublicSiteFrame>
          </AuthProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
