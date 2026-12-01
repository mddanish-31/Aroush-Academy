import React, { Suspense } from "react";
import type { Metadata } from "next";
import { CmsPageRenderer } from "@/components/common/CmsPageRenderer";
import { DemoPageClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SYSTEM_PAGES } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("terms");
  return {
    title: page?.seo.title || "Terms of Use and Conditions",
    description: page?.seo.description || "Current portal use information for ArousH Academy.",
    alternates: { canonical: "/terms" },
    ...(page?.seo.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

async function TermsContent() {
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("terms")]);
  const fallback = DEFAULT_SYSTEM_PAGES.find((p) => p.slug === "terms")!;
  return (
    <MaintenanceGate site={cms.site}>
      {isServerAuthMode() ? (
        <CmsPageRenderer page={page ?? fallback} />
      ) : (
        <DemoPageClientGate slug="terms" fallbackPage={page ?? fallback} />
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
