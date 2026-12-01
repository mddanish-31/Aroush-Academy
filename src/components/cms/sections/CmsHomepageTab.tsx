"use client";

import React from "react";
import type { CmsContent } from "@/lib/cms/content";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { CmsFacultyExperienceEditor } from "./CmsFacultyExperienceEditor";
import { CmsFaqEnquiryEditor } from "./CmsFaqEnquiryEditor";
import { CmsHomepageOverview } from "./CmsHomepageOverview";
import { CmsMethodologyFeaturesEditor } from "./CmsMethodologyFeaturesEditor";
import { CmsNavigationManager } from "./CmsNavigationManager";
import { CmsProgramsSubjectsEditor } from "./CmsProgramsSubjectsEditor";

export type HomepageCmsSubTab =
  | "overview"
  | "courses"
  | "what-we-teach"
  | "methodology"
  | "why-choose"
  | "faculty"
  | "experience"
  | "faqs"
  | "enquiry"
  | "footer"
  | "reviews"
  | "hero-protected"
  | "custom";

export function CmsHomepageTab({
  subTab,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
  onSelectSubTab,
  onJumpSection,
}: {
  subTab: HomepageCmsSubTab;
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  onSelectSubTab: (sub: HomepageCmsSubTab) => void;
  onJumpSection: (group: string, sub?: string) => void;
}) {
  switch (subTab) {
    case "courses":
    case "what-we-teach":
      return (
        <CmsProgramsSubjectsEditor
          mode={subTab}
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          mediaAssets={mediaAssets}
          onUploadFile={onUploadFile}
        />
      );
    case "methodology":
    case "why-choose":
      return (
        <CmsMethodologyFeaturesEditor
          mode={subTab}
          draft={draft}
          onUpdateDraft={onUpdateDraft}
        />
      );
    case "faculty":
    case "experience":
    case "hero-protected":
      return (
        <CmsFacultyExperienceEditor
          mode={subTab}
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          mediaAssets={mediaAssets}
          onUploadFile={onUploadFile}
        />
      );
    case "faqs":
    case "enquiry":
    case "reviews":
    case "custom":
      return (
        <CmsFaqEnquiryEditor
          mode={subTab}
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          onJumpSection={onJumpSection}
        />
      );
    case "footer":
      return <CmsNavigationManager draft={draft} onUpdateDraft={onUpdateDraft} />;
    default:
      return (
        <CmsHomepageOverview
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          onSelectSubTab={(next) => onSelectSubTab(next as HomepageCmsSubTab)}
        />
      );
  }
}
