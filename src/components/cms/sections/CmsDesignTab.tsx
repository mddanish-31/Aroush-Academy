"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Check, Copy, RotateCcw, Trash2, Upload } from "lucide-react";
import type { DesignTokensConfig } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { contrastRatioHex, isValidHexColor } from "@/lib/cms/contrast";
import { DEFAULT_DESIGN_TOKENS } from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { CmsCard, CmsField, CmsMediaPickerField, cmsInputStyle } from "../CmsPrimitives";

const COLOR_FIELDS: { key: keyof DesignTokensConfig; label: string }[] = [
  { key: "limestoneLight", label: "Page Background (Light Limestone)" },
  { key: "surface", label: "Card & Form Surface" },
  { key: "limestone", label: "Warm Limestone Border / Highlight" },
  { key: "limestoneMuted", label: "Muted Limestone Fill" },
  { key: "brick", label: "Primary Button & Brand Accent (Brick Red)" },
  { key: "brickHover", label: "Primary Button Hover" },
  { key: "brickDark", label: "Underline & Link Accent" },
  { key: "sage", label: "Dusty Sage Secondary" },
  { key: "sageDark", label: "Deep Sage Action / Accent" },
  { key: "sageDeep", label: "Sidebar Background" },
  { key: "sageLight", label: "Soft Sage Tint" },
  { key: "ink", label: "Primary Text (Deep Ink)" },
  { key: "inkMuted", label: "Secondary Text" },
];

export function CmsDesignTab({
  subTab,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
  onUpdateMediaMeta,
  onDeleteMedia,
}: {
  subTab: "theme" | "branding" | "media";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string, alt?: string, caption?: string) => Promise<MediaAssetSummary | null>;
  onUpdateMediaMeta: (id: string, patch: { alt?: string; caption?: string; folder?: string }) => Promise<boolean>;
  onDeleteMedia: (id: string) => Promise<boolean>;
}) {
  const [folderFilter, setFolderFilter] = useState("all");
  const [uploading, setUploading] = useState(false);
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadFolder, setUploadFolder] = useState("general");
  const [mediaMessage, setMediaMessage] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const design = draft.site.design ?? DEFAULT_DESIGN_TOKENS;

  function setDesign(patch: Partial<DesignTokensConfig>) {
    onUpdateDraft({
      ...draft,
      site: {
        ...draft.site,
        design: { ...design, ...patch },
      },
    });
  }

  if (subTab === "branding") {
    return (
      <CmsCard title="Branding, Logo & Favicon" subtitle="Manage your academy title, subtitle, monogram, custom logo, and browser favicon.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Academy Name">
              <input
                value={draft.site.siteName}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, siteName: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Header Subtitle">
              <input
                value={draft.site.headerSubtitle ?? "Azhar Sir - Park Circus"}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, headerSubtitle: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Fallback Monogram Letter (when no image logo is uploaded)">
              <input
                maxLength={3}
                value={draft.site.logoMark ?? "A"}
                onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, logoMark: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
          </div>

          <CmsField label="Academy Tagline">
            <input
              value={draft.site.tagline}
              onChange={(e) => onUpdateDraft({ ...draft, site: { ...draft.site, tagline: e.target.value } })}
              style={cmsInputStyle}
            />
          </CmsField>

          <CmsMediaPickerField
            label="Custom Logo Image (leave blank to use monogram mark)"
            value={draft.site.logoUrl ?? ""}
            onChange={(url) => onUpdateDraft({ ...draft, site: { ...draft.site, logoUrl: url } })}
            mediaAssets={mediaAssets}
            stockGallery={draft.media.campus}
            onUploadFile={(file, f) => onUploadFile(file, f)}
            folder="branding"
          />

          <CmsMediaPickerField
            label="Custom Browser Favicon (.png or .ico)"
            value={draft.site.faviconUrl ?? ""}
            onChange={(url) => onUpdateDraft({ ...draft, site: { ...draft.site, faviconUrl: url } })}
            mediaAssets={mediaAssets}
            stockGallery={[]}
            onUploadFile={(file, f) => onUploadFile(file, f)}
            folder="branding"
          />
        </div>
      </CmsCard>
    );
  }

  if (subTab === "media") {
    const visibleAssets = folderFilter === "all" ? mediaAssets : mediaAssets.filter((a) => a.folder === folderFilter);

    async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
      const file = e.target.files?.[0];
      if (!file) return;
      setUploading(true);
      setMediaMessage("");
      try {
        const uploaded = await onUploadFile(file, uploadFolder, uploadAlt || file.name, uploadCaption);
        if (uploaded) {
          setUploadAlt("");
          setUploadCaption("");
          setMediaMessage(`Uploaded ${uploaded.filename} (${uploaded.url})`);
        } else {
          setMediaMessage("Upload failed. Ensure file is PNG, JPEG, WEBP, GIF, or ICO and under 2 MB.");
        }
      } catch (err) {
        setMediaMessage(
          err instanceof Error && err.message
            ? err.message
            : "Upload failed. Ensure file is PNG, JPEG, WEBP, GIF, or ICO and under 2 MB.",
        );
      } finally {
        setUploading(false);
        e.target.value = "";
      }
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard title="Upload New Image" subtitle="Upload PNG, JPEG, WEBP, GIF, or ICO images up to 2 MB directly into your library.">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
            <CmsField label="Folder Category">
              <select value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} style={cmsInputStyle}>
                <option value="general">General</option>
                <option value="hero">Hero Gallery</option>
                <option value="campus">Campus Photos</option>
                <option value="courses">Courses / Classes</option>
                <option value="faculty">Faculty Portraits</option>
                <option value="branding">Logo & Branding</option>
              </select>
            </CmsField>
            <CmsField label="Alt Text (Accessibility)">
              <input value={uploadAlt} onChange={(e) => setUploadAlt(e.target.value)} placeholder="Describe the image" style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Caption (Optional)">
              <input value={uploadCaption} onChange={(e) => setUploadCaption(e.target.value)} placeholder="Caption below photo" style={cmsInputStyle} />
            </CmsField>
          </div>
          <label
            className="btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              cursor: uploading ? "wait" : "pointer",
            }}
          >
            <Upload size={15} />
            <span>{uploading ? "Uploading..." : "Select & Upload Image"}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon" onChange={handleUpload} disabled={uploading} style={{ display: "none" }} />
          </label>
          {mediaMessage && <p role="status" style={{ marginTop: "10px", marginBottom: 0, fontSize: "var(--text-xs)", fontWeight: 600 }}>{mediaMessage}</p>}
        </CmsCard>

        <CmsCard
          title="Uploaded Media Assets"
          subtitle="Copy an asset URL or select it directly inside any section image picker."
          action={
            <select aria-label="Filter media folder" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)} style={{ ...cmsInputStyle, width: "160px" }}>
              <option value="all">All Folders</option>
              <option value="general">General</option>
              <option value="hero">Hero</option>
              <option value="campus">Campus</option>
              <option value="courses">Courses</option>
              <option value="faculty">Faculty</option>
              <option value="branding">Branding</option>
            </select>
          }
        >
          {visibleAssets.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
              No uploaded media assets yet. Stock Unsplash images also remain available in every picker.
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
              {visibleAssets.map((asset) => (
                <div
                  key={asset.id}
                  style={{
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-md)",
                    padding: "10px",
                    backgroundColor: "var(--brand-limestone-light)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <Image
                    src={asset.url}
                    alt={asset.alt}
                    width={240}
                    height={130}
                    unoptimized
                    style={{ width: "100%", height: "130px", objectFit: "cover", borderRadius: "var(--radius-sm)" }}
                  />
                  <div style={{ fontSize: "12px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {asset.filename}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>
                    {asset.folder} &bull; {Math.round(asset.byteSize / 1024)} KB
                  </div>
                  <input
                    aria-label={`Alt text for ${asset.filename}`}
                    defaultValue={asset.alt}
                    onBlur={(e) => {
                      if (e.target.value !== asset.alt) void onUpdateMediaMeta(asset.id, { alt: e.target.value });
                    }}
                    style={{ ...cmsInputStyle, fontSize: "12px", padding: "6px 8px" }}
                  />
                  <div style={{ display: "flex", gap: "6px", justifyContent: "space-between" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: "11px", padding: "5px 8px", flex: 1 }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(asset.url);
                        setCopiedId(asset.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                    >
                      {copiedId === asset.id ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedId === asset.id ? "Copied" : "Copy URL"}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${asset.filename}`}
                      onClick={() => { void onDeleteMedia(asset.id); }}
                      style={{ padding: "5px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-danger)", cursor: "pointer" }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      </div>
    );
  }

  const contrastChecks = [
    { label: "Ink Text on Page Background", ratio: contrastRatioHex(design.ink, design.limestoneLight), min: 4.5 },
    { label: "Ink Text on Surface Card", ratio: contrastRatioHex(design.ink, design.surface), min: 4.5 },
    { label: "White Text on Primary Button", ratio: contrastRatioHex("#FFFFFF", design.brick), min: 4.5 },
    { label: "Secondary Text on Surface Card", ratio: contrastRatioHex(design.inkMuted, design.surface), min: 4.5 },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Colours & Accessibility Contrast"
        subtitle="Warm Limestone, Brick Red, and Dusty Sage design tokens. Avoid low-contrast combinations."
        action={
          <button type="button" className="btn-secondary" onClick={() => setDesign(DEFAULT_DESIGN_TOKENS)} style={{ fontSize: "var(--text-xs)" }}>
            <RotateCcw size={13} />
            <span>Reset Default Palette</span>
          </button>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-5)" }}>
          {COLOR_FIELDS.map(({ key, label }) => {
            const hexValue = String(design[key]);
            const validHex = isValidHexColor(hexValue);
            return (
              <div
                key={key}
                style={{
                  border: validHex ? "1px solid var(--color-border)" : "1px solid var(--color-danger)",
                  borderRadius: "var(--radius-md)",
                  padding: "10px",
                  backgroundColor: "var(--brand-limestone-light)",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <input
                  type="color"
                  aria-label={label}
                  value={validHex ? hexValue : String(DEFAULT_DESIGN_TOKENS[key])}
                  onChange={(e) => setDesign({ [key]: e.target.value.toUpperCase() })}
                  style={{ width: "36px", height: "36px", border: "1px solid var(--color-border)", borderRadius: "6px", padding: 0, cursor: "pointer", background: "none" }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--brand-ink)" }}>{label}</div>
                  <input
                    aria-label={`${label} hex`}
                    aria-invalid={!validHex}
                    value={hexValue}
                    maxLength={7}
                    onChange={(e) => setDesign({ [key]: e.target.value.toUpperCase() })}
                    style={{
                      ...cmsInputStyle,
                      marginTop: "4px",
                      padding: "4px 8px",
                      fontSize: "12px",
                      fontFamily: "var(--font-mono)",
                      borderColor: validHex ? "var(--color-input-border)" : "var(--color-danger)",
                    }}
                  />
                  {!validHex && (
                    <div role="alert" style={{ fontSize: "11px", color: "var(--color-danger)", marginTop: "3px", fontWeight: 600 }}>
                      Use valid #RRGGBB hex
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}>
          <strong style={{ fontSize: "12px", display: "block", marginBottom: "8px" }}>WCAG AA Readability Check</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "8px" }}>
            {contrastChecks.map((check) => {
              const pass = check.ratio >= check.min;
              return (
                <div key={check.label} style={{ fontSize: "12px", color: pass ? "var(--color-success)" : "var(--color-danger)", fontWeight: 600 }}>
                  {check.label}: {check.ratio.toFixed(2)}:1 ({pass ? "Pass" : "Low contrast"})
                </div>
              );
            })}
          </div>
        </div>
      </CmsCard>

      <CmsCard title="Typography & Font Pairings" subtitle="Select preloaded display headings and body fonts.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)" }}>
          <CmsField label="Display Heading Font">
            <select
              value={design.displayFont}
              onChange={(e) => setDesign({ displayFont: e.target.value as DesignTokensConfig["displayFont"] })}
              style={cmsInputStyle}
            >
              <option value="fraunces">Fraunces (Default Editorial)</option>
              <option value="georgia">Georgia Classic Serif</option>
              <option value="manrope">Manrope Geometric Sans</option>
            </select>
          </CmsField>
          <CmsField label="Body Copy Font">
            <select
              value={design.bodyFont}
              onChange={(e) => setDesign({ bodyFont: e.target.value as DesignTokensConfig["bodyFont"] })}
              style={cmsInputStyle}
            >
              <option value="manrope">Manrope (Default Sans)</option>
              <option value="system">System UI Clean Sans</option>
              <option value="georgia">Georgia Editorial Serif</option>
            </select>
          </CmsField>
          <CmsField label="Base Type Size">
            <select
              value={design.fontScale}
              onChange={(e) => setDesign({ fontScale: e.target.value as DesignTokensConfig["fontScale"] })}
              style={cmsInputStyle}
            >
              <option value="compact">Compact (15px)</option>
              <option value="default">Default (16px)</option>
              <option value="comfortable">Comfortable (17px)</option>
            </select>
          </CmsField>
        </div>
      </CmsCard>
    </div>
  );
}
