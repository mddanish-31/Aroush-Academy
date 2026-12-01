import React, { Suspense } from "react";
import type { Metadata } from "next";
import { CmsPageRenderer } from "@/components/common/CmsPageRenderer";
import { DemoPageClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SYSTEM_PAGES } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("privacy");
  return {
    title: page?.seo.title || "Privacy Policy",
    description: page?.seo.description || "Current privacy notice for the ArousH Academy website and account portal.",
    alternates: { canonical: "/privacy" },
    ...(page?.seo.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

async function PrivacyContent() {
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("privacy")]);
  const fallback = DEFAULT_SYSTEM_PAGES.find((p) => p.slug === "privacy")!;
  return (
    <MaintenanceGate site={cms.site}>
      {isServerAuthMode() ? (
        <CmsPageRenderer page={page ?? fallback} />
      ) : (
        <DemoPageClientGate slug="privacy" fallbackPage={page ?? fallback} />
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
