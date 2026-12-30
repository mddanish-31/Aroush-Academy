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
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("terms")]);
  return buildPublicPageMetadata({
    cms,
    pathname: "/terms",
    title: page?.seo.title || page?.title || "Terms of Use and Conditions",
    description:
      page?.seo.description ||
      page?.summary ||
      "Current portal use information for ArousH Academy.",
    ogImageUrl: page?.seo.ogImageUrl,
    pageNoIndex: page?.seo.noIndex,
  });
}

async function TermsContent() {
  await connection();
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("terms")]);
  const fallback = DEFAULT_SYSTEM_PAGES.find((p) => p.slug === "terms")!;
  const resolved = page ?? fallback;
  const seo = cms.site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: resolved.title, path: "/terms" },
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
        <DemoPageClientGate slug="terms" fallbackPage={resolved} />
      )}
    </MaintenanceGate>
  );
}

export default function TermsPage() {
  return (
    <Suspense fallback={<div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>Loading page...</div>}>
      <TermsContent />
    </Suspense>
  );
}
