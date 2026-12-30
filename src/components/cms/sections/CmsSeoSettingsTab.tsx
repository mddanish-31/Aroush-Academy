"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_GENERAL_CONFIG, DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { CmsCard, CmsField, CmsMediaPickerField, CmsToggle, cmsInputStyle } from "../CmsPrimitives";

export interface CmsRevisionRow {
  id: string;
  version: number;
  action: string;
  createdAt: string;
}

export function CmsSeoSettingsTab({
  subTab,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
  history,
  onRollback,
  busy,
}: {
  subTab: "seo" | "contact" | "general";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  history: CmsRevisionRow[];
  onRollback: (revisionId: string) => Promise<void>;
  busy: boolean;
}) {
  const seo = draft.site.seo ?? DEFAULT_SEO_CONFIG;
  const general = draft.site.general ?? DEFAULT_GENERAL_CONFIG;

  function setSeo(patch: Partial<typeof seo>) {
    onUpdateDraft({ ...draft, site: { ...draft.site, seo: { ...seo, ...patch } } });
  }

  function setGeneral(patch: Partial<typeof general>) {
    onUpdateDraft({ ...draft, site: { ...draft.site, general: { ...general, ...patch } } });
  }

  if (subTab === "contact") {
    return (
      <CmsCard title="Campus Contact Details" subtitle="Changes automatically update the Enquiry card, Footer, and schema markup.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsField label="Campus Street Address">
            <textarea
              rows={2}
              value={draft.site.address}
              onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, address: e.target.value } })}
              style={cmsInputStyle}
            />
          </CmsField>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Primary Phone">
              <input
                value={draft.site.phone}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, phone: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Secondary Phone (Optional)">
              <input
                value={draft.site.phoneSecondary ?? ""}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, phoneSecondary: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Admissions Email">
              <input
                type="email"
                value={draft.site.email}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, email: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="WhatsApp Number (Optional)">
              <input
                placeholder="e.g. +91 98830 05641"
                value={draft.site.whatsappNumber ?? ""}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, whatsappNumber: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
          </div>
          <CmsField label="Google Maps Share Link (Optional)" hint="If filled, displays an 'Open directions on Google Maps' link.">
            <input
              type="url"
              placeholder="https://maps.google.com/..."
              value={draft.site.googleMapsUrl ?? ""}
              onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, googleMapsUrl: e.target.value } })}
              style={cmsInputStyle}
            />
          </CmsField>
        </div>
      </CmsCard>
    );
  }

  if (subTab === "general") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard title="General Website Settings & Maintenance Mode" subtitle="Manage institutional identity, active academic session, and visitor maintenance status.">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Institutional Legal Name">
                <input value={general.legalName} onChange={(e) => setGeneral({ legalName: e.target.value })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Academic Session Label">
                <input value={general.academicSession} onChange={(e) => setGeneral({ academicSession: e.target.value })} style={cmsInputStyle} />
              </CmsField>
            </div>

            <CmsToggle
              label="Enable Maintenance Mode on Public Pages"
              checked={general.maintenanceEnabled}
              description="Displays a calm notice to public visitors while signed-in administrators continue seeing the live preview and CMS."
              onChange={(checked) => setGeneral({ maintenanceEnabled: checked })}
            />

            {general.maintenanceEnabled && (
              <>
                <CmsField label="Maintenance Heading">
                  <input value={general.maintenanceTitle} onChange={(e) => setGeneral({ maintenanceTitle: e.target.value })} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Maintenance Visitor Message">
                  <textarea rows={3} value={general.maintenanceMessage} onChange={(e) => setGeneral({ maintenanceMessage: e.target.value })} style={cmsInputStyle} />
                </CmsField>
              </>
            )}
          </div>
        </CmsCard>

        <CmsCard title="Saved Versions & Rollback History" subtitle="Restore an earlier saved or published snapshot at any time.">
          {history.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
              Revision snapshots appear after you save or publish edits.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {history.map((rev) => (
                <div
                  key={rev.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--color-border-subtle)",
                    backgroundColor: "var(--brand-limestone-light)",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ fontSize: "13px" }}>
                    <strong>Version {rev.version}</strong> &bull; {rev.action} &bull;{" "}
                    <span style={{ color: "var(--color-text-secondary)" }}>{new Date(rev.createdAt).toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => { void onRollback(rev.id); }}
                    style={{ fontSize: "12px", padding: "5px 10px" }}
                  >
                    <RotateCcw size={13} />
                    <span>Restore Version</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard title="Search Engine Optimization (SEO)" subtitle="Control global metadata, Open Graph social preview, and search crawler rules.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Default Meta Title">
              <input value={seo.defaultTitle} onChange={(e) => setSeo({ defaultTitle: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Title Template (use %s for page title)">
              <input value={seo.titleTemplate} onChange={(e) => setSeo({ titleTemplate: e.target.value })} style={cmsInputStyle} />
            </CmsField>
          </div>
          <CmsField label="Meta Description">
            <textarea rows={2} value={seo.defaultDescription} onChange={(e) => setSeo({ defaultDescription: e.target.value })} style={cmsInputStyle} />
          </CmsField>
          <CmsField label="Keywords (comma separated)">
            <input value={seo.keywords} onChange={(e) => setSeo({ keywords: e.target.value })} style={cmsInputStyle} />
          </CmsField>
          <CmsField label="Canonical Domain URL (Optional)" hint="Example: https://aroushacademy.in (leave blank to use server site URL).">
            <input value={seo.canonicalBaseUrl} onChange={(e) => setSeo({ canonicalBaseUrl: e.target.value })} style={cmsInputStyle} />
          </CmsField>

          <CmsMediaPickerField
            label="Default Open Graph / Social Share Image"
            value={seo.ogImageUrl || draft.media.og.url}
            onChange={(url) => setSeo({ ogImageUrl: url })}
            mediaAssets={mediaAssets}
            stockGallery={[draft.media.og, ...draft.media.campus]}
            onUploadFile={onUploadFile}
            folder="branding"
          />

          <CmsToggle
            label="Allow Search Engines to Index Website (robots.txt)"
            checked={seo.robotsAllowIndexing}
            description="Requires server environment variable SITE_INDEXING_ENABLED=true on the production domain before search engines are permitted to index public pages."
            onChange={(checked) => setSeo({ robotsAllowIndexing: checked })}
          />
          <CmsField label="Disallowed Robots Paths (one per line)">
            <textarea
              rows={4}
              value={seo.disallowPaths.join("\n")}
              onChange={(e) =>
                setSeo({
                  disallowPaths: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                })
              }
              style={{ ...cmsInputStyle, fontFamily: "var(--font-mono)", fontSize: "12px" }}
            />
          </CmsField>
        </div>
      </CmsCard>

      <CmsCard title="Search Result Preview" subtitle="Approximate appearance on search engines.">
        <div style={{ padding: "14px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)" }}>
          <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
            {seo.canonicalBaseUrl || "https://aroushacademy.in"}
          </div>
          <div style={{ fontSize: "18px", fontWeight: 600, color: "var(--brand-ink)", marginTop: "4px" }}>
            {seo.defaultTitle || draft.site.siteName}
          </div>
          <div style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "4px", lineHeight: 1.5 }}>
            {seo.defaultDescription || draft.hero.subheadline}
          </div>
        </div>
      </CmsCard>
    </div>
  );
}
