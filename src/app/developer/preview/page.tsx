import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { WebsiteSections } from "@/components/landing/WebsiteSections";
import { PreviewChromeSync } from "@/components/common/PreviewChromeSync";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { validateCmsContent } from "@/lib/cms/content";
import { readCmsEditor } from "@/lib/cms/store";

export const metadata = {
  title: "Unpublished website preview",
  robots: { index: false, follow: false },
};

async function Preview() {
  await connection();
  if (!isServerAuthMode())
    return <main>Preview is unavailable outside server mode.</main>;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "developer" && user.role !== "academy-admin")
    return <main role="alert">Access denied.</main>;
  const editor = await readCmsEditor();
  if (!validateCmsContent(editor.draft))
    return <main role="alert">The saved draft is invalid.</main>;
  return (
    <>
      <PreviewChromeSync site={editor.draft.site} media={editor.draft.media} />
      <div
        style={{
          background: "var(--brand-sage-deep)",
          color: "var(--brand-white)",
          padding: 12,
          textAlign: "center",
          fontWeight: 600,
        }}
      >
        Unpublished preview - Saved draft version {editor.version}
      </div>
      <WebsiteSections content={editor.draft} />
    </>
  );
}

export default function PreviewPage() {
  return (
    <Suspense fallback={<main role="status">Loading preview...</main>}>
      <Preview />
    </Suspense>
  );
}
