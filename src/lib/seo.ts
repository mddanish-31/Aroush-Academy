import type { Metadata } from "next";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { SITE_URL } from "@/lib/siteUrl";

export const ALWAYS_DISALLOWED_PATHS: string[] = [
  "/dashboard",
  "/dashboard/",
  "/cms",
  "/cms/",
  "/developer",
  "/developer/",
  "/login",
  "/register",
  "/activate",
  "/verify",
  "/verify/",
  "/api",
  "/api/",
];

const PRIVATE_ROUTE_PREFIXES = [
  "/dashboard",
  "/cms",
  "/developer",
  "/login",
  "/register",
  "/activate",
  "/verify",
  "/api",
];

export const PRIVATE_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
};

export function isPreviewDeployment(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL_ENV === "preview") return true;
  if (env.CONTEXT === "deploy-preview" || env.CONTEXT === "branch-deploy") return true;
  if (env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main") return true;
  return false;
}

export function isSiteIndexingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (isPreviewDeployment(env)) return false;
  return env.SITE_INDEXING_ENABLED?.trim().toLowerCase() === "true";
}

export function isPrivateRoutePath(pathname: string): boolean {
  const clean = (pathname || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  return PRIVATE_ROUTE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export function resolveCanonicalBaseUrl(cmsCanonicalBaseUrl?: string): string {
  const candidate = cmsCanonicalBaseUrl?.trim() ?? "";
  if (candidate && /^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString().replace(/\/+$/, "");
      }
    } catch {
      return SITE_URL;
    }
  }
  return SITE_URL;
}

export function resolveAbsoluteSeoUrl(value: string, baseUrl: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return new URL(path, `${baseUrl.replace(/\/+$/, "")}/`).toString();
}

export function resolvePublicRobots(cmsAllowIndexing: boolean, pageNoIndex = false): Metadata["robots"] {
  if (!isSiteIndexingEnabled() || !cmsAllowIndexing || pageNoIndex) {
    return { index: false, follow: false };
  }
  return { index: true, follow: true };
}

export function stripTrailingBrandSuffix(rawTitle: string, siteName: string): string {
  const title = rawTitle.trim();
  if (!title) return "";
  const names = Array.from(new Set([siteName.trim(), "ArousH Academy", "Aroush Academy"].filter(Boolean)));
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const suffixRe = new RegExp(`\\s*(?:-|\\|)\\s*${escaped}$`, "i");
    if (suffixRe.test(title)) {
      const stripped = title.replace(suffixRe, "").trim();
      if (stripped.length > 0) return stripped;
    }
  }
  return title;
}

function formatTemplatedTitle(pageTitle: string, titleTemplate: string, siteName: string): string {
  const template = titleTemplate.includes("%s") ? titleTemplate : `%s | ${siteName}`;
  return template.replace("%s", pageTitle);
}

export function mergeDisallowedPaths(customPaths?: string[]): string[] {
  const merged = new Set<string>(ALWAYS_DISALLOWED_PATHS);
  for (const entry of customPaths ?? []) {
    const trimmed = entry.trim();
    if (!trimmed || trimmed === "/") continue;
    merged.add(trimmed.startsWith("/") ? trimmed : `/${trimmed}`);
  }
  return Array.from(merged);
}

export function buildPublicPageMetadata(options: {
  cms: CmsContent;
  pathname: string;
  title?: string;
  description?: string;
  ogImageUrl?: string;
  ogImageAlt?: string;
  pageNoIndex?: boolean;
  isHome?: boolean;
}): Metadata {
  const { cms, pathname, pageNoIndex = false, isHome = false } = options;
  const { site, hero, media } = cms;
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const siteName = site.siteName || "ArousH Academy";
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const canonicalPath = pathname === "/" ? "/" : pathname.startsWith("/") ? pathname : `/${pathname}`;
  const rawTitle = (options.title || "").trim() || seo.defaultTitle || siteName;
  const cleanSubTitle = stripTrailingBrandSuffix(rawTitle, siteName) || rawTitle;
  const titleTemplate = seo.titleTemplate || `%s | ${siteName}`;
  const socialTitle = isHome ? rawTitle : formatTemplatedTitle(cleanSubTitle, titleTemplate, siteName);
  const description = (options.description || "").trim() || seo.defaultDescription || hero.subheadline;
  const ogImageSource = (options.ogImageUrl || "").trim() || seo.ogImageUrl || media.og.url;
  const ogImage = resolveAbsoluteSeoUrl(ogImageSource, baseUrl);
  const ogImageAlt = (options.ogImageAlt || "").trim() || media.og.alt || siteName;

  return {
    title: isHome ? { absolute: rawTitle } : cleanSubTitle,
    description,
    alternates: { canonical: canonicalPath },
    robots: resolvePublicRobots(seo.robotsAllowIndexing !== false, pageNoIndex),
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: canonicalPath,
      siteName,
      title: socialTitle,
      description,
      images: [
        {
          url: ogImage,
          width: media.og.width,
          height: media.og.height,
          alt: ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [ogImage],
    },
  };
}

export function serializeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replaceAll("<", "\\u003c");
}

function collectVerifiedSameAs(cms: CmsContent): string[] {
  const results: string[] = [];
  for (const link of cms.site.socialLinks ?? []) {
    if (link.enabled === false) continue;
    const raw = (link.url || "").trim();
    if (!/^https?:\/\//i.test(raw)) continue;
    try {
      const parsed = new URL(raw);
      const cleanPath = parsed.pathname.replace(/\/+$/, "");
      if (cleanPath.length > 0) {
        results.push(parsed.toString());
      }
    } catch {
      continue;
    }
  }
  return results;
}

export function buildOrganizationAndWebsiteJsonLd(cms: CmsContent, baseUrl: string) {
  const { site, hero } = cms;
  const seo = site.seo ?? DEFAULT_SEO_CONFIG;
  const legalName = site.general?.legalName?.trim() || site.siteName;
  const siteName = site.siteName || legalName;
  const description = seo.defaultDescription || hero.subheadline;
  const logoUrl = resolveAbsoluteSeoUrl(site.logoUrl?.trim() || "/icons/icon-512.png", baseUrl);
  const sameAs = collectVerifiedSameAs(cms);

  const organization: Record<string, unknown> = {
    "@type": "EducationalOrganization",
    "@id": `${baseUrl}/#organization`,
    name: legalName,
    url: baseUrl,
    description,
    logo: logoUrl,
  };

  if (siteName && siteName !== legalName) {
    organization.alternateName = siteName;
  }
  if (site.phone?.trim()) {
    organization.telephone = site.phone.trim();
  }
  if (site.email?.trim()) {
    organization.email = site.email.trim();
  }
  if (site.address?.trim()) {
    organization.address = {
      "@type": "PostalAddress",
      streetAddress: site.address.trim(),
      addressCountry: "IN",
    };
  }
  if (sameAs.length > 0) {
    organization.sameAs = sameAs;
  }

  const website: Record<string, unknown> = {
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    url: baseUrl,
    name: siteName,
    description,
    inLanguage: "en-IN",
    publisher: {
      "@id": `${baseUrl}/#organization`,
    },
  };

  return {
    "@context": "https://schema.org",
    "@graph": [organization, website],
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  baseUrl: string
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: resolveAbsoluteSeoUrl(item.path, baseUrl),
    })),
  };
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
