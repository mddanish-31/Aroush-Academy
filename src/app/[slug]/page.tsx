import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CmsPageRenderer } from "@/components/common/CmsPageRenderer";
import { DemoPageClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";
import {
  buildBreadcrumbJsonLd,
  buildPublicPageMetadata,
  PRIVATE_ROBOTS,
  resolveCanonicalBaseUrl,
  serializeJsonLd,
} from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage(slug)]);
  if (!page || page.status !== "published") {
    return {
      title: "Page Not Found",
      description: "The requested page could not be found on the ArousH Academy website.",
      robots: PRIVATE_ROBOTS,
    };
  }
  return buildPublicPageMetadata({
    cms,
    pathname: `/${page.slug}`,
    title: page.seo.title || page.title,
    description: page.seo.description || page.summary,
    ogImageUrl: page.seo.ogImageUrl,
    pageNoIndex: page.seo.noIndex,
  });
}

async function DynamicPageContent({ params }: Props) {
  await connection();
  const { slug } = await params;
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage(slug)]);
  if (!isServerAuthMode()) {
    return (
      <MaintenanceGate site={cms.site}>
        <DemoPageClientGate slug={slug} fallbackPage={page} />
      </MaintenanceGate>
    );
  }
  if (!page || page.status !== "published") {
    notFound();
  }
  const seo = cms.site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: page.title, path: `/${page.slug}` },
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
      <CmsPageRenderer page={page} />
    </MaintenanceGate>
  );
}

export default function CmsDynamicPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>Loading page...</div>}>
      <DynamicPageContent params={params} />
    </Suspense>
  );
}
