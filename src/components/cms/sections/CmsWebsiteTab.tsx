"use client";

import React from "react";
import type { CmsPageData } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { CmsHomepageManager } from "./CmsHomepageManager";
import { CmsNavigationManager } from "./CmsNavigationManager";
import { CmsPagesManager } from "./CmsPagesManager";

export function CmsWebsiteTab({
  subTab,
  draft,
  onUpdateDraft,
  pages,
  onSavePage,
  onDeletePage,
  mediaAssets,
  onUploadFile,
  onJumpSection,
}: {
  subTab: "homepage" | "pages" | "navigation";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  pages: CmsPageData[];
  onSavePage: (page: CmsPageData) => Promise<boolean>;
  onDeletePage: (slug: string) => Promise<boolean>;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  onJumpSection: (group: string, sub?: string) => void;
}) {
  if (subTab === "pages") {
    return (
      <CmsPagesManager
        pages={pages}
        onSavePage={onSavePage}
        onDeletePage={onDeletePage}
        onJumpSection={onJumpSection}
      />
    );
  }

  if (subTab === "navigation") {
    return <CmsNavigationManager draft={draft} onUpdateDraft={onUpdateDraft} />;
  }

  return (
    <CmsHomepageManager
      draft={draft}
      onUpdateDraft={onUpdateDraft}
      mediaAssets={mediaAssets}
      onUploadFile={onUploadFile}
      onJumpSection={onJumpSection}
    />
  );
}
