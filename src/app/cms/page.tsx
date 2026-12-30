import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CmsWorkspace } from "@/components/cms/CmsWorkspace";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";

export const metadata = {
  title: "Website CMS - ArousH Academy",
  description: "Manage website content, classes, teachers, enquiries, design, and settings.",
  robots: { index: false, follow: false },
};

async function ProtectedCms() {
  await connection();
  if (isServerAuthMode()) {
    let user;
    try {
      user = await getCurrentUser();
    } catch {
      return (
        <main role="alert" style={{ padding: "var(--space-8)", maxWidth: 640, margin: "0 auto" }}>
          <h1>CMS temporarily unavailable</h1>
          <p>Your session could not be verified right now. Please refresh and try again.</p>
        </main>
      );
    }
    if (!user) redirect("/login");
    if (user.role !== "academy-admin" && user.role !== "developer") {
      return (
        <div role="alert" style={{ padding: "var(--space-8)", maxWidth: 640, margin: "0 auto" }}>
          <h1>Access denied</h1>
          <p>Administrator permissions are required to open the Website CMS.</p>
        </div>
      );
    }
  }
  return <CmsWorkspace />;
}

export default function CmsPage() {
  return (
    <Suspense fallback={<div role="status" style={{ padding: "var(--space-8)" }}>Loading CMS workspace...</div>}>
      <ProtectedCms />
    </Suspense>
  );
}
