import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CmsWorkspace } from "@/components/cms/CmsWorkspace";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";

export const metadata = {
  title: "Website CMS",
  robots: { index: false, follow: false },
};

async function Editor() {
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
    if (user.role !== "developer" && user.role !== "academy-admin")
      return <main role="alert">Access denied.</main>;
  }
  return <CmsWorkspace />;
}

export default function DeveloperPage() {
  return (
    <Suspense fallback={<main role="status">Loading website CMS...</main>}>
      <Editor />
    </Suspense>
  );
}
