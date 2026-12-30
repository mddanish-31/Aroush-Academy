"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Eye,
  Monitor,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Tablet,
  Trash2,
} from "lucide-react";
import { Footer, SocialGlyph } from "@/components/common/Footer";
import { WorkspaceSectionTransition } from "@/components/common/WorkspaceSectionTransition";
import type {
  FooterBadgeIcon,
  FooterColumn,
  FooterConfig,
  FooterLinkItem,
  FooterWordmarkFont,
  SocialLink,
} from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import {
  isValidExternalHttpUrl,
  shouldRenderFooterForPath,
  validateFooterSiteSettings,
} from "@/lib/cms/content";
import {
  DEFAULT_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_ADMISSIONS_HEADING,
  DEFAULT_FOOTER_ADMISSIONS_TEXT,
  DEFAULT_FOOTER_BADGE_TEXT,
  DEFAULT_FOOTER_COLUMNS,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_FOOTER_CTA_HREF,
  DEFAULT_FOOTER_CTA_LABEL,
  DEFAULT_FOOTER_DESIGN,
} from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import {
  arrayMove,
  CmsAddButton,
  CmsCard,
  CmsField,
  CmsMediaPickerField,
  CmsOrderButtons,
  CmsToggle,
  cmsInputStyle,
  cmsSubCardStyle,
  updateAt,
} from "../CmsPrimitives";
import { CmsFooterDesignPanel } from "./CmsFooterDesignPanel";

type FooterSectionTab =
  | "all"
  | "branding"
  | "typography"
  | "navigation"
  | "admissions"
  | "social"
  | "copyright"
  | "design";
type PreviewViewport = "desktop" | "tablet" | "mobile";

const CORE_SOCIAL_PLATFORMS = [
  "Facebook",
  "Instagram",
  "YouTube",
  "WhatsApp",
  "LinkedIn",
];

function mergeManagedSocialLinks(existing: SocialLink[]): SocialLink[] {
  const list = [...existing];
  for (const platform of CORE_SOCIAL_PLATFORMS) {
    const exists = list.some((item) => item.platform.trim().toLowerCase() === platform.toLowerCase());
    if (!exists) {
      list.push({
        platform,
        url: "",
        label: `Connect on ${platform}`,
        enabled: false,
      });
    }
  }
  return list;
}

export function CmsFooterManager({
  draft,
  publishedContent,
  onUpdateDraft,
  onRevertToPublished,
  onSaveDraft,
  onPublish,
  mediaAssets,
  onUploadFile,
  isServerMode = false,
  hasUnpublished = false,
  busy = false,
  showActions = true,
}: {
  draft: CmsContent;
  publishedContent?: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  onRevertToPublished?: () => void;
  onSaveDraft?: () => Promise<unknown>;
  onPublish?: () => Promise<unknown>;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  isServerMode?: boolean;
  hasUnpublished?: boolean;
  busy?: boolean;
  showActions?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<FooterSectionTab>("all");
  const [previewMode, setPreviewMode] = useState<"draft" | "published">("draft");
  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [previewRouteKind, setPreviewRouteKind] = useState<"homepage" | "public">("homepage");
  const [forceShowHiddenPreview, setForceShowHiddenPreview] = useState(false);

  const footerCfg = { ...DEFAULT_FOOTER_CONFIG, ...(draft.site.footer ?? {}) };
  const footerDesign = { ...DEFAULT_FOOTER_DESIGN, ...(footerCfg.design ?? {}) };
  const footerCols = draft.site.footerColumns && draft.site.footerColumns.length > 0 ? draft.site.footerColumns : DEFAULT_FOOTER_COLUMNS;
  const primaryCol = footerCols[0];
  const socialRows = mergeManagedSocialLinks(draft.site.socialLinks ?? []);

  const legacyVisible = draft.site.footerVisible !== false;
  const homeFooterVisible = footerCfg.footerHomeVisible ?? legacyVisible;
  const publicPagesFooterVisible = footerCfg.footerPublicPagesVisible ?? legacyVisible;

  const previewSource = previewMode === "published" && publishedContent ? publishedContent : draft;
  const previewFooterCfg = {
    ...DEFAULT_FOOTER_CONFIG,
    ...(previewSource.site.footer ?? {}),
  };
  const previewLegacyVis = previewSource.site.footerVisible !== false;
  const previewHomeVis = previewFooterCfg.footerHomeVisible ?? previewLegacyVis;
  const previewPublicVis = previewFooterCfg.footerPublicPagesVisible ?? previewLegacyVis;

  const validationErrors = validateFooterSiteSettings(draft.site, { allowDataImage: !isServerMode });

  function setSite(patch: Partial<CmsContent["site"]>) {
    onUpdateDraft({ ...draft, site: { ...draft.site, ...patch } });
  }

  function setFooter(patch: Partial<FooterConfig>) {
    const nextFooter = { ...footerCfg, ...patch };
    const nextHome = nextFooter.footerHomeVisible ?? legacyVisible;
    const nextPublic = nextFooter.footerPublicPagesVisible ?? legacyVisible;
    setSite({
      footerVisible: nextHome || nextPublic,
      footer: nextFooter,
    });
  }

  function updatePrimaryColumn(nextCol: FooterColumn) {
    setSite({ footerColumns: [nextCol, ...footerCols.slice(1)] });
  }

  function updatePrimaryLinks(nextLinks: FooterLinkItem[]) {
    updatePrimaryColumn({ ...primaryCol, links: nextLinks });
  }

  function commitSocialRows(nextRows: SocialLink[]) {
    setSite({ socialLinks: nextRows });
  }

  const previewRoutePath = previewRouteKind === "homepage" ? "/" : "/public-page";
  const previewVisibleOnSelectedRoute = shouldRenderFooterForPath(
    previewSource.site,
    previewRoutePath,
  );
  const previewWidth = viewport === "desktop" ? "100%" : viewport === "tablet" ? "768px" : "390px";
  const showSection = (id: FooterSectionTab) => activeTab === "all" || activeTab === id;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Live Footer Preview"
        subtitle="Renders the production Footer component directly. Switch Draft vs Published and Desktop, Tablet, or Mobile width."
        action={
          showActions && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              {onRevertToPublished && publishedContent && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={onRevertToPublished}
                  style={{ fontSize: "var(--text-xs)" }}
                >
                  <RotateCcw size={13} />
                  <span>Revert to Published</span>
                </button>
              )}
              {onSaveDraft && (
                <button
                  type="button"
                  className="btn-soft"
                  disabled={busy}
                  onClick={() => void onSaveDraft()}
                  style={{ fontSize: "var(--text-xs)" }}
                >
                  <Save size={13} />
                  <span>Save Draft</span>
                </button>
              )}
              {onPublish && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy}
                  onClick={() => void onPublish()}
                  style={{ fontSize: "var(--text-xs)" }}
                >
                  <Send size={13} />
                  <span>Publish Live</span>
                </button>
              )}
              <a
                href={isServerMode ? "/developer/preview" : "/"}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ fontSize: "var(--text-xs)", display: "inline-flex", alignItems: "center", gap: "5px" }}
              >
                <Eye size={13} />
                <span>{isServerMode ? "Preview Draft" : "Open Website"}</span>
              </a>
            </div>
          )
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {validationErrors.length > 0 && (
            <div
              role="alert"
              style={{
                padding: "12px 14px",
                borderRadius: "var(--radius-md)",
                backgroundColor: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                color: "var(--color-danger)",
                fontSize: "12.5px",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <AlertCircle size={14} />
                <span>Fix these footer validation issues before saving or publishing:</span>
              </strong>
              {validationErrors.map((err, i) => (
                <div key={i}>- {err}</div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                onClick={() => setPreviewMode("draft")}
                className={previewMode === "draft" ? "btn-accent" : "btn-secondary"}
                style={{ fontSize: "12px", padding: "6px 12px" }}
              >
                Draft Preview {hasUnpublished ? "(Unsaved / Unpublished)" : "(Synced)"}
              </button>
              {publishedContent && (
                <button
                  type="button"
                  onClick={() => setPreviewMode("published")}
                  className={previewMode === "published" ? "btn-accent" : "btn-secondary"}
                  style={{ fontSize: "12px", padding: "6px 12px" }}
                >
                  Published Live Version
                </button>
              )}
            </div>

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="group" aria-label="Footer preview route scope">
                {(
                  [
                    ["homepage", "Homepage (/)"],
                    ["public", "Other Pages"],
                  ] as const
                ).map(([routeId, routeLabel]) => (
                  <button
                    key={routeId}
                    type="button"
                    aria-pressed={previewRouteKind === routeId}
                    onClick={() => setPreviewRouteKind(routeId)}
                    className={previewRouteKind === routeId ? "btn-primary" : "btn-secondary"}
                    style={{ fontSize: "12px", padding: "6px 10px" }}
                  >
                    {routeLabel}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="group" aria-label="Footer preview viewport">
                {(
                  [
                    ["desktop", "Desktop", Monitor],
                    ["tablet", "Tablet 768px", Tablet],
                    ["mobile", "Mobile 390px", Smartphone],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={viewport === id}
                    onClick={() => setViewport(id)}
                    className={viewport === id ? "btn-primary" : "btn-secondary"}
                    style={{ fontSize: "12px", padding: "6px 10px", display: "inline-flex", alignItems: "center", gap: "5px" }}
                  >
                    <Icon size={13} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(!previewHomeVis || !previewPublicVis) && (
            <div
              role="status"
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-warning-bg)",
                border: "1px solid var(--color-warning-border)",
                color: "var(--color-warning)",
                fontSize: "12px",
                fontWeight: 600,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <span>
                Visibility status ({previewMode}): Homepage (/) is {previewHomeVis ? "ON" : "OFF"}; Other Pages is{" "}
                {previewPublicVis ? "ON" : "OFF"}.
              </span>
              {!previewVisibleOnSelectedRoute && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setForceShowHiddenPreview((prev) => !prev)}
                  style={{ fontSize: "11px", padding: "4px 10px" }}
                >
                  {forceShowHiddenPreview ? "Simulate Hidden State" : "Show Hidden Footer to Edit"}
                </button>
              )}
            </div>
          )}

          <div
            data-testid="cms-footer-preview-frame"
            data-preview-mode={previewMode}
            data-preview-viewport={viewport}
            data-preview-route={previewRouteKind}
            style={{
              overflowX: "auto",
              padding: "12px",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--brand-limestone-light)",
            }}
          >
            {previewVisibleOnSelectedRoute || forceShowHiddenPreview ? (
              <div
                style={{
                  width: previewWidth,
                  maxWidth: "100%",
                  minWidth: viewport === "desktop" ? undefined : previewWidth,
                  margin: "0 auto",
                  borderRadius: "var(--radius-md)",
                  overflow: "hidden",
                  boxShadow: "var(--shadow-md)",
                }}
              >
                <Footer
                  settings={previewSource.site}
                  media={previewSource.media}
                  previewForceVisible={forceShowHiddenPreview}
                  pathname={previewRoutePath}
                />
              </div>
            ) : (
              <div
                style={{
                  padding: "32px 20px",
                  textAlign: "center",
                  color: "var(--color-text-secondary)",
                  fontSize: "13px",
                  backgroundColor: "var(--color-surface)",
                  borderRadius: "var(--radius-sm)",
                  border: "1px dashed var(--color-border)",
                }}
              >
                Footer is currently hidden on{" "}
                <strong>{previewRouteKind === "homepage" ? "Homepage (/)" : "Other Pages"}</strong> in this{" "}
                {previewMode} state. Enable the toggle below or click Show Hidden Footer to Edit to preview styling.
              </div>
            )}
          </div>
        </div>
      </CmsCard>

      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist" aria-label="Footer manager sections">
        {(
          [
            ["all", "All Controls"],
            ["branding", "A. Branding & Visibility"],
            ["typography", "B. Wordmark Typography"],
            ["navigation", "C. Navigation"],
            ["admissions", "D. Admissions Desk"],
            ["social", "E. Connect / Socials"],
            ["copyright", "F. Copyright & Badge"],
            ["design", "G. Appearance"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={activeTab === id ? "btn-accent" : "btn-secondary"}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            {label}
          </button>
        ))}
      </div>

      <WorkspaceSectionTransition
        transitionKey={activeTab}
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}
      >
      {showSection("branding") && (
        <CmsCard
          title="A. Footer Branding &amp; Page Visibility"
          subtitle="Control independent visibility for Homepage (/) vs all other pages, custom academic illustration, and wordmark text."
          action={
            footerCfg.illustrationUrl ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setFooter({ illustrationUrl: "" })}
                style={{ fontSize: "12px", padding: "7px 12px" }}
              >
                <RotateCcw size={13} />
                <span>Reset to Built-In Illustration</span>
              </button>
            ) : undefined
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "var(--space-3)" }}>
              <CmsToggle
                label="Show Footer on Homepage"
                checked={homeFooterVisible}
                description="Controls only the homepage (/). Works independently of all other pages."
                onChange={(checked) => setFooter({ footerHomeVisible: checked })}
              />
              <CmsToggle
                label="Show Footer on Other Pages"
                checked={publicPagesFooterVisible}
                description="Controls every page except the homepage (/), including informational routes, FAQ, Privacy, Terms, custom CMS pages, and Dashboard."
                onChange={(checked) => setFooter({ footerPublicPagesVisible: checked })}
              />
              <CmsToggle
                label="Show Footer Illustration"
                checked={footerCfg.illustrationVisible !== false}
                description="Display custom uploaded artwork or the built-in book, cap, and flame silhouette."
                onChange={(checked) => setFooter({ illustrationVisible: checked })}
              />
              <CmsToggle
                label="Show Oversized Wordmark"
                checked={footerCfg.wordmarkVisible !== false}
                description="Display the heavy uppercase wordmark across the bottom of the footer."
                onChange={(checked) => setFooter({ wordmarkVisible: checked })}
              />
            </div>

            <CmsMediaPickerField
              label="Academic Illustration (leave blank for built-in flame and book SVG)"
              value={footerCfg.illustrationUrl ?? ""}
              onChange={(url) => setFooter({ illustrationUrl: url })}
              mediaAssets={mediaAssets}
              stockGallery={draft.media.campus}
              onUploadFile={onUploadFile}
              folder="branding"
            />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Illustration Max Width (px)">
                <input
                  type="number"
                  min={80}
                  max={1600}
                  value={footerCfg.illustrationWidthPx ?? 1200}
                  onChange={(e) => setFooter({ illustrationWidthPx: Number(e.target.value) || 1200 })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Illustration Height (px, 0 = Auto)">
                <input
                  type="number"
                  min={0}
                  max={800}
                  value={footerCfg.illustrationHeightPx ?? 0}
                  onChange={(e) => setFooter({ illustrationHeightPx: Math.max(0, Number(e.target.value) || 0) })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Illustration Alignment">
                <select
                  value={footerCfg.illustrationAlign ?? "center"}
                  onChange={(e) => setFooter({ illustrationAlign: e.target.value as "left" | "center" | "right" })}
                  style={cmsInputStyle}
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </CmsField>
              <CmsField label="Wordmark Text" hint="Leave blank to inherit Academy Name.">
                <input
                  value={footerCfg.wordmarkText ?? ""}
                  placeholder={(draft.site.siteName || "ArousH Academy").toUpperCase()}
                  onChange={(e) => setFooter({ wordmarkText: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("typography") && (
        <CmsCard
          title="B. Wordmark Typography"
          subtitle="Configure licensed wordmark typeface, weight, responsive sizing limits, width, tracking, and alignment without distorting glyphs."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: "var(--space-4)" }}>
              <CmsField
                label="Wordmark Font Family"
                hint="Besley Heavy is the licensed fallback while ROADSTORE awaits commercial licensing."
              >
                <select
                  value={footerCfg.wordmarkFontFamily ?? "besley"}
                  onChange={(e) => setFooter({ wordmarkFontFamily: e.target.value as FooterWordmarkFont })}
                  style={cmsInputStyle}
                >
                  <option value="besley">Besley Heavy (Recommended SIL OFL)</option>
                  <option value="fraunces">Fraunces (Editorial Display Serif)</option>
                  <option value="manrope">Manrope (Modern Bold Sans)</option>
                </select>
              </CmsField>
              <CmsField label="Wordmark Font Weight">
                <select
                  value={footerCfg.wordmarkFontWeight ?? 900}
                  onChange={(e) => setFooter({ wordmarkFontWeight: Number(e.target.value) as 700 | 800 | 900 })}
                  style={cmsInputStyle}
                >
                  <option value={900}>Black Heavy (900)</option>
                  <option value={800}>Extra Bold (800)</option>
                  <option value={700}>Bold (700)</option>
                </select>
              </CmsField>
              <CmsField label="Wordmark Text Alignment">
                <select
                  value={footerCfg.wordmarkAlign ?? "center"}
                  onChange={(e) => setFooter({ wordmarkAlign: e.target.value as "left" | "center" | "right" })}
                  style={cmsInputStyle}
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </CmsField>
              <CmsField label="Maximum Wordmark Width (px, 0 = Full)">
                <input
                  type="number"
                  min={0}
                  max={1600}
                  value={footerCfg.wordmarkMaxWidthPx ?? 1280}
                  onChange={(e) => setFooter({ wordmarkMaxWidthPx: Math.max(0, Number(e.target.value) || 0) })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Base Font Size (px)">
                <input
                  type="number"
                  min={36}
                  max={160}
                  value={footerCfg.wordmarkFontSizePx ?? 100}
                  onChange={(e) => setFooter({ wordmarkFontSizePx: Number(e.target.value) || 100 })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Wordmark Scale (%)">
                <input
                  type="number"
                  min={60}
                  max={140}
                  value={footerCfg.wordmarkFontSizeScale ?? 100}
                  onChange={(e) => setFooter({ wordmarkFontSizeScale: Number(e.target.value) || 100 })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Letter Spacing (em)">
                <input
                  type="number"
                  step={0.005}
                  min={-0.1}
                  max={0.2}
                  value={footerCfg.wordmarkLetterSpacingEm ?? -0.045}
                  onChange={(e) => setFooter({ wordmarkLetterSpacingEm: Number(e.target.value) })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Responsive Desktop Size (px)">
                <input
                  type="number"
                  min={36}
                  max={160}
                  value={footerCfg.wordmarkDesktopSizePx ?? 102}
                  onChange={(e) => setFooter({ wordmarkDesktopSizePx: Number(e.target.value) || 102 })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Responsive Tablet Size (px)">
                <input
                  type="number"
                  min={24}
                  max={120}
                  value={footerCfg.wordmarkTabletSizePx ?? 60}
                  onChange={(e) => setFooter({ wordmarkTabletSizePx: Number(e.target.value) || 60 })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Responsive Mobile Size (px)">
                <input
                  type="number"
                  min={18}
                  max={72}
                  value={footerCfg.wordmarkMobileSizePx ?? 30}
                  onChange={(e) => setFooter({ wordmarkMobileSizePx: Number(e.target.value) || 30 })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("navigation") && (
        <CmsCard
          title="C. Navigation Manager"
          subtitle="Manage the left-column Navigation links, order, destinations, and visibility."
          action={
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => updatePrimaryColumn(structuredClone(DEFAULT_FOOTER_COLUMNS[0]))}
                style={{ fontSize: "12px", padding: "7px 12px" }}
              >
                Reset 4 Essential Links
              </button>
              <CmsAddButton
                label="Add Footer Link"
                onClick={() =>
                  updatePrimaryLinks([
                    ...primaryCol.links,
                    { id: `fl-${Date.now()}`, label: "New Link", href: "/#enquiry", enabled: true },
                  ])
                }
              />
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsField label="Navigation Column Heading">
              <input
                value={primaryCol.title}
                onChange={(e) => updatePrimaryColumn({ ...primaryCol, title: e.target.value })}
                style={cmsInputStyle}
              />
            </CmsField>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {primaryCol.links.map((ln, lIdx) => (
                <div
                  key={ln.id}
                  style={{
                    ...cmsSubCardStyle,
                    padding: "12px",
                    display: "flex",
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: "10px",
                    alignItems: "center",
                  }}
                >
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600, minWidth: "64px" }}>
                    <input
                      type="checkbox"
                      aria-label={`Enable footer link ${ln.label}`}
                      checked={ln.enabled !== false}
                      onChange={(e) => updatePrimaryLinks(updateAt(primaryCol.links, lIdx, { enabled: e.target.checked }))}
                    />
                    Show
                  </label>
                  <input
                    aria-label="Footer link label"
                    value={ln.label}
                    onChange={(e) => updatePrimaryLinks(updateAt(primaryCol.links, lIdx, { label: e.target.value }))}
                    style={{ ...cmsInputStyle, flex: "1 1 160px" }}
                  />
                  <input
                    aria-label="Footer link URL"
                    value={ln.href}
                    onChange={(e) => updatePrimaryLinks(updateAt(primaryCol.links, lIdx, { href: e.target.value }))}
                    style={{ ...cmsInputStyle, flex: "1 1 160px" }}
                  />
                  <CmsOrderButtons
                    index={lIdx}
                    total={primaryCol.links.length}
                    onMoveUp={() => updatePrimaryLinks(arrayMove(primaryCol.links, lIdx, lIdx - 1))}
                    onMoveDown={() => updatePrimaryLinks(arrayMove(primaryCol.links, lIdx, lIdx + 1))}
                    onRemove={() => updatePrimaryLinks(primaryCol.links.filter((_, idx) => idx !== lIdx))}
                  />
                </div>
              ))}
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("admissions") && (
        <CmsCard title="D. Admissions Desk Manager" subtitle="Control centre-column heading, invitation copy, CTA button, and element visibility.">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "var(--space-3)" }}>
              <CmsToggle
                label="Show Admissions Heading"
                checked={footerCfg.admissionsHeadingVisible !== false}
                onChange={(checked) => setFooter({ admissionsHeadingVisible: checked })}
              />
              <CmsToggle
                label="Show Supporting Text"
                checked={footerCfg.admissionsTextVisible !== false}
                onChange={(checked) => setFooter({ admissionsTextVisible: checked })}
              />
              <CmsToggle
                label="Show Enquiry CTA Button"
                checked={footerCfg.admissionsCtaVisible !== false}
                onChange={(checked) => setFooter({ admissionsCtaVisible: checked })}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Admissions Heading">
                <input
                  value={draft.site.footerAdmissionsHeading ?? DEFAULT_FOOTER_ADMISSIONS_HEADING}
                  onChange={(e) => setSite({ footerAdmissionsHeading: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Admissions Supporting Text">
                <input
                  value={draft.site.footerAdmissionsText ?? DEFAULT_FOOTER_ADMISSIONS_TEXT}
                  onChange={(e) => setSite({ footerAdmissionsText: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="CTA Button Label">
                <input
                  value={draft.site.footerCtaLabel ?? DEFAULT_FOOTER_CTA_LABEL}
                  onChange={(e) => setSite({ footerCtaLabel: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="CTA Button Destination">
                <input
                  value={draft.site.footerCtaHref ?? DEFAULT_FOOTER_CTA_HREF}
                  onChange={(e) => setSite({ footerCtaHref: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("social") && (
        <CmsCard
          title="E. Connect / Social Media Manager"
          subtitle="Configure Facebook, Instagram, YouTube, WhatsApp, LinkedIn, display order, visibility, URL validation, and live icon previews."
          action={
            <CmsAddButton
              label="Add Social Link"
              onClick={() =>
                commitSocialRows([
                  ...socialRows,
                  { platform: "Website", url: "", label: "Connect with us", enabled: false },
                ])
              }
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-4)" }}>
              <CmsToggle
                label="Show Social Media Icons Row"
                checked={footerCfg.socialVisible !== false}
                description="Disabled platforms and invalid URLs never display publicly."
                onChange={(checked) => setFooter({ socialVisible: checked })}
              />
              <CmsField label="Right Column Heading">
                <input
                  value={footerCfg.socialHeading ?? "Connect"}
                  onChange={(e) => setFooter({ socialHeading: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>

            <datalist id="aroush-social-platforms">
              <option value="LinkedIn" />
              <option value="Instagram" />
              <option value="YouTube" />
              <option value="WhatsApp" />
              <option value="Facebook" />
            </datalist>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {socialRows.map((social, idx) => {
                const urlValidOrBlank = social.url.trim() === "" ? social.enabled !== true : isValidExternalHttpUrl(social.url);
                const invalidEnabledUrl = social.enabled === true && !isValidExternalHttpUrl(social.url);
                const invalidUrlText = social.url.trim() !== "" && !isValidExternalHttpUrl(social.url);
                return (
                  <div
                    key={`${social.platform}-${idx}`}
                    style={{
                      ...cmsSubCardStyle,
                      borderColor: invalidEnabledUrl || invalidUrlText ? "var(--color-danger)" : "var(--color-border)",
                      padding: "12px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                      <div
                        aria-hidden="true"
                        title={`Icon preview for ${social.platform}`}
                        style={{
                          width: "38px",
                          height: "38px",
                          borderRadius: "var(--radius-full)",
                          backgroundColor: footerDesign.socialBgColor,
                          color: footerDesign.socialFgColor,
                          border: "1px solid var(--color-border)",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <SocialGlyph platform={social.platform} size={17} />
                      </div>

                      <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 700, minWidth: "74px" }}>
                        <input
                          type="checkbox"
                          aria-label={`Enable ${social.platform}`}
                          checked={social.enabled === true}
                          onChange={(e) => commitSocialRows(updateAt(socialRows, idx, { enabled: e.target.checked }))}
                        />
                        Show
                      </label>

                      <input
                        list="aroush-social-platforms"
                        value={social.platform}
                        aria-label="Platform name"
                        onChange={(e) => {
                          const nextPlatform = e.target.value;
                          const nextLabel =
                            !social.label || social.label.startsWith("Connect on ")
                              ? `Connect on ${nextPlatform || "Social"}`
                              : social.label;
                          commitSocialRows(updateAt(socialRows, idx, { platform: nextPlatform, label: nextLabel }));
                        }}
                        style={{ ...cmsInputStyle, maxWidth: "145px", fontWeight: 600 }}
                      />

                      <input
                        value={social.url}
                        aria-label={`${social.platform} URL`}
                        aria-invalid={!urlValidOrBlank}
                        placeholder="https://..."
                        onChange={(e) => commitSocialRows(updateAt(socialRows, idx, { url: e.target.value }))}
                        style={{ ...cmsInputStyle, flex: "1 1 200px" }}
                      />

                      <input
                        value={social.label}
                        aria-label={`${social.platform} accessible label`}
                        placeholder="Accessible aria-label"
                        onChange={(e) => commitSocialRows(updateAt(socialRows, idx, { label: e.target.value }))}
                        style={{ ...cmsInputStyle, flex: "1 1 160px" }}
                      />

                      <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <CmsOrderButtons
                          index={idx}
                          total={socialRows.length}
                          onMoveUp={() => commitSocialRows(arrayMove(socialRows, idx, idx - 1))}
                          onMoveDown={() => commitSocialRows(arrayMove(socialRows, idx, idx + 1))}
                        />
                        {!CORE_SOCIAL_PLATFORMS.some((p) => p.toLowerCase() === social.platform.trim().toLowerCase()) && (
                          <button
                            type="button"
                            aria-label={`Remove ${social.platform}`}
                            onClick={() => commitSocialRows(socialRows.filter((_, i) => i !== idx))}
                            style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "6px" }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                    {(invalidEnabledUrl || invalidUrlText) && (
                      <div role="alert" style={{ fontSize: "12px", color: "var(--color-danger)", fontWeight: 600 }}>
                        Enter a valid external URL starting with https:// or http:// (disabled links remain hidden).
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("copyright") && (
        <CmsCard title="F. Copyright &amp; Brand Badge" subtitle="Manage copyright notice, year behavior, brand badge icon, and visibility toggles.">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "var(--space-3)" }}>
              <CmsToggle
                label="Show Copyright Notice"
                checked={footerCfg.copyrightVisible !== false}
                onChange={(checked) => setFooter({ copyrightVisible: checked })}
              />
              <CmsToggle
                label="Use Automatic Current Year"
                checked={footerCfg.copyrightAutoYear === true}
                onChange={(checked) => setFooter({ copyrightAutoYear: checked })}
              />
              <CmsToggle
                label="Show Academy Brand Badge"
                checked={footerCfg.badgeVisible !== false}
                onChange={(checked) => setFooter({ badgeVisible: checked })}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Copyright Line">
                <input
                  value={draft.site.copyrightText ?? DEFAULT_COPYRIGHT_TEXT}
                  onChange={(e) => setSite({ copyrightText: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Copyright Year Override" hint="Ignored when Automatic Current Year is checked.">
                <input
                  value={footerCfg.copyrightYear ?? "2026"}
                  disabled={footerCfg.copyrightAutoYear === true}
                  onChange={(e) => setFooter({ copyrightYear: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Academy Brand Badge Text">
                <input
                  value={draft.site.footerBadgeText ?? DEFAULT_FOOTER_BADGE_TEXT}
                  onChange={(e) => setSite({ footerBadgeText: e.target.value })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Brand Badge Icon">
                <select
                  value={footerCfg.badgeIcon ?? "GraduationCap"}
                  onChange={(e) => setFooter({ badgeIcon: e.target.value as FooterBadgeIcon })}
                  style={cmsInputStyle}
                >
                  <option value="GraduationCap">Graduation Cap</option>
                  <option value="Award">Award Crest</option>
                  <option value="BookOpen">Open Book</option>
                  <option value="ShieldCheck">Verified Shield</option>
                  <option value="Sparkles">Academic Sparkles</option>
                </select>
              </CmsField>
            </div>
          </div>
        </CmsCard>
      )}

      {showSection("design") && (
        <CmsFooterDesignPanel
          design={footerDesign}
          onChange={(nextDesign) => setFooter({ design: nextDesign })}
        />
      )}
      </WorkspaceSectionTransition>
    </div>
  );
}
