import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsPageRenderer } from "@/components/common/CmsPageRenderer";
import { DemoPageClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicPage(slug);
  if (!page) {
    return { title: "Page Not Found", robots: { index: false, follow: false } };
  }
  return {
    title: page.seo.title || page.title,
    description: page.seo.description || page.summary,
    alternates: { canonical: `/${page.slug}` },
    ...(page.seo.ogImageUrl ? { openGraph: { images: [page.seo.ogImageUrl] } } : {}),
    ...(page.seo.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

async function DynamicPageContent({ params }: Props) {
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
  return (
    <MaintenanceGate site={cms.site}>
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
