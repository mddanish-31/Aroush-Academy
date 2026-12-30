import React, { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { DemoHomeRenderer } from "@/components/landing/DemoHomeRenderer";
import { WebsiteSections } from "@/components/landing/WebsiteSections";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getPublicCms } from "@/lib/cms/publicContent";
import { buildPublicPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const cms = await getPublicCms();
  return buildPublicPageMetadata({
    cms,
    pathname: "/",
    isHome: true,
  });
}

async function HomeContent() {
  await connection();
  const content = await getPublicCms();
  return (
    <MaintenanceGate site={content.site}>
      {isServerAuthMode() ? (
        <WebsiteSections content={content} />
      ) : (
        <DemoHomeRenderer initialCms={content} />
      )}
    </MaintenanceGate>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<main role="status">Loading website...</main>}>
      <HomeContent />
    </Suspense>
  );
}
