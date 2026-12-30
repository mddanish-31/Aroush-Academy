import React, { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { CmsPageRenderer } from "@/components/common/CmsPageRenderer";
import { DemoPageClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SEO_CONFIG, DEFAULT_SYSTEM_PAGES } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";
import {
  buildBreadcrumbJsonLd,
  buildPublicPageMetadata,
  resolveCanonicalBaseUrl,
  serializeJsonLd,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("privacy")]);
  return buildPublicPageMetadata({
    cms,
    pathname: "/privacy",
    title: page?.seo.title || page?.title || "Privacy Policy",
    description:
      page?.seo.description ||
      page?.summary ||
      "Current privacy notice for the ArousH Academy website and account portal.",
    ogImageUrl: page?.seo.ogImageUrl,
    pageNoIndex: page?.seo.noIndex,
  });
}

async function PrivacyContent() {
  await connection();
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("privacy")]);
  const fallback = DEFAULT_SYSTEM_PAGES.find((p) => p.slug === "privacy")!;
  const resolved = page ?? fallback;
  const seo = cms.site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: resolved.title, path: "/privacy" },
      ],
      baseUrl
    )
  );
  return (
    <MaintenanceGate site={cms.site}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />
      {isServerAuthMode() ? (
        <CmsPageRenderer page={resolved} />
      ) : (
        <DemoPageClientGate slug="privacy" fallbackPage={resolved} />
      )}
    </MaintenanceGate>
  );
}

export default function PrivacyPage() {
  return (
    <Suspense fallback={<div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>Loading page...</div>}>
      <PrivacyContent />
    </Suspense>
  );
}
