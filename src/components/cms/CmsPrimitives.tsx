"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Copy, Image as ImageIcon, Plus, Trash2, Upload, X } from "lucide-react";
import type { MediaItem } from "@/content/types";
import { isValidHexColor } from "@/lib/cms/contrast";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";

export function arrayMove<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function updateAt<T>(arr: T[], index: number, patch: Partial<T>): T[] {
  return arr.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
}

export const cmsInputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--color-input-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--brand-ink)",
  fontSize: "var(--text-sm)",
  boxSizing: "border-box",
};

export function CmsCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{
        backgroundColor: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--space-6)",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "var(--space-4)",
          flexWrap: "wrap",
          marginBottom: "var(--space-4)",
          paddingBottom: "var(--space-3)",
          borderBottom: "1px solid var(--color-border-subtle)",
        }}
      >
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--brand-ink)", margin: 0 }}>
            {title}
          </h2>
          {subtitle && (
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", margin: "4px 0 0 0" }}>
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function CmsField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--brand-ink)" }}>
      <span>{label}</span>
      {children}
      {hint && <span style={{ fontWeight: 400, color: "var(--color-text-secondary)", fontSize: "11px" }}>{hint}</span>}
    </label>
  );
}

export function CmsToggle({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "10px",
        padding: "10px 12px",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--color-border)",
        backgroundColor: checked ? "var(--brand-limestone-light)" : "var(--color-surface)",
        cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "var(--brand-brick)" }}
      />
      <span>
        <span style={{ display: "block", fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--brand-ink)" }}>
          {label}
        </span>
        {description && (
          <span style={{ display: "block", fontSize: "12px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

export function CmsOrderButtons({
  index,
  total,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onRemove,
  canRemove = true,
}: {
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate?: () => void;
  onRemove?: () => void;
  canRemove?: boolean;
}) {
  const iconBtn: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "5px 8px",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--color-border)",
    backgroundColor: "var(--color-surface)",
    color: "var(--brand-ink)",
    cursor: "pointer",
    fontSize: "12px",
    gap: "4px",
  };
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
      <button type="button" onClick={onMoveUp} disabled={index === 0} aria-label="Move up" style={{ ...iconBtn, opacity: index === 0 ? 0.4 : 1 }}>
        <ArrowUp size={13} />
      </button>
      <button type="button" onClick={onMoveDown} disabled={index >= total - 1} aria-label="Move down" style={{ ...iconBtn, opacity: index >= total - 1 ? 0.4 : 1 }}>
        <ArrowDown size={13} />
      </button>
      {onDuplicate && (
        <button type="button" onClick={onDuplicate} aria-label="Duplicate item" style={iconBtn}>
          <Copy size={13} />
        </button>
      )}
      {onRemove && canRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove item" style={{ ...iconBtn, color: "var(--color-danger)" }}>
          <Trash2 size={13} />
        </button>
      )}
    </div>
  );
}

function PickerGrid({
  title,
  items,
  selectedUrl,
  onSelect,
}: {
  title: string;
  items: { key: string; url: string; alt: string; label: string }[];
  selectedUrl: string;
  onSelect: (url: string) => void;
}) {
  return (
    <div>
      <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--color-text-secondary)", marginBottom: "6px" }}>
        {title}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: "8px" }}>
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.url)}
            style={{
              padding: "4px",
              borderRadius: "var(--radius-sm)",
              border: selectedUrl === item.url ? "2px solid var(--brand-brick)" : "1px solid var(--color-border)",
              backgroundColor: "var(--color-surface)",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <Image
              src={item.url}
              alt={item.alt}
              width={120}
              height={64}
              unoptimized
              style={{ width: "100%", height: "64px", objectFit: "cover", borderRadius: "4px", display: "block" }}
            />
            <span style={{ display: "block", fontSize: "10px", marginTop: "3px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--brand-ink)" }}>
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CmsMediaPickerField({
  label,
  value,
  onChange,
  mediaAssets,
  stockGallery,
  onUploadFile,
  folder = "general",
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  mediaAssets: MediaAssetSummary[];
  stockGallery: MediaItem[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  folder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const uploaded = await onUploadFile(file, folder);
      if (uploaded) {
        onChange(uploaded.url);
        setOpen(false);
      } else {
        setUploadError("Upload could not be completed. Use PNG, JPEG, WEBP, GIF, or ICO under 2 MB.");
      }
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : "Upload could not be completed. Use PNG, JPEG, WEBP, GIF, or ICO under 2 MB.",
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--brand-ink)" }}>{label}</span>
      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        {value.trim() && (
          <Image
            src={value}
            alt="Preview"
            width={48}
            height={48}
            unoptimized
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "var(--radius-sm)",
              objectFit: "cover",
              border: "1px solid var(--color-border)",
              flexShrink: 0,
            }}
          />
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://... or /api/media/..."
          style={{ ...cmsInputStyle, flex: 1, minWidth: "200px" }}
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setOpen((prev) => !prev)}
          style={{ fontSize: "var(--text-xs)", padding: "8px 12px" }}
        >
          <ImageIcon size={14} />
          <span>{open ? "Close Picker" : "Choose / Upload"}</span>
        </button>
        {value.trim() && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onChange("")}
            aria-label={`Remove ${label}`}
            style={{ fontSize: "var(--text-xs)", padding: "8px 10px", color: "var(--color-danger)" }}
          >
            <Trash2 size={14} />
            <span>Remove</span>
          </button>
        )}
      </div>

      {open && (
        <div
          style={{
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            backgroundColor: "var(--brand-limestone-light)",
            padding: "12px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "7px 12px",
                borderRadius: "var(--radius-md)",
                backgroundColor: "var(--brand-brick)",
                color: "var(--brand-white)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: uploading ? "wait" : "pointer",
              }}
            >
              <Upload size={14} />
              <span>{uploading ? "Uploading..." : "Upload Image (Max 2 MB)"}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon" onChange={handleFileSelect} disabled={uploading} style={{ display: "none" }} />
            </label>
            <button type="button" onClick={() => setOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--brand-ink)" }} aria-label="Close media picker">
              <X size={16} />
            </button>
          </div>
          {uploadError && <p role="alert" style={{ color: "var(--color-danger)", fontSize: "12px", margin: 0 }}>{uploadError}</p>}

          {mediaAssets.length > 0 && (
            <PickerGrid
              title="Uploaded Library"
              selectedUrl={value}
              onSelect={(url) => {
                onChange(url);
                setOpen(false);
              }}
              items={mediaAssets.map((a) => ({ key: a.id, url: a.url, alt: a.alt, label: a.filename }))}
            />
          )}

          <PickerGrid
            title="Academy Gallery Photos"
            selectedUrl={value}
            onSelect={(url) => {
              onChange(url);
              setOpen(false);
            }}
            items={stockGallery.map((s) => ({ key: s.id, url: s.url, alt: s.alt, label: s.caption || s.id }))}
          />
        </div>
      )}
    </div>
  );
}

export function CmsAddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-soft" style={{ fontSize: "var(--text-xs)", padding: "8px 14px" }}>
      <Plus size={14} />
      <span>{label}</span>
    </button>
  );
}

export const cmsSubCardStyle: React.CSSProperties = {
  border: "1px solid var(--color-border)",
  borderRadius: "var(--radius-md)",
  padding: "var(--space-4)",
  backgroundColor: "var(--brand-limestone-light)",
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-3)",
};

export function CmsSectionHeaderFields({
  eyebrow,
  heading,
  subtitle,
  onChange,
}: {
  eyebrow: string;
  heading: string;
  subtitle?: string;
  onChange: (patch: { eyebrow?: string; heading?: string; subtitle?: string }) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-3)" }}>
        <CmsField label="Eyebrow Label">
          <input value={eyebrow} onChange={(e) => onChange({ eyebrow: e.target.value })} style={cmsInputStyle} />
        </CmsField>
        <CmsField label="Section Heading">
          <input value={heading} onChange={(e) => onChange({ heading: e.target.value })} style={cmsInputStyle} />
        </CmsField>
      </div>
      {subtitle !== undefined && (
        <CmsField label="Section Subtitle">
          <textarea rows={2} value={subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} style={cmsInputStyle} />
        </CmsField>
      )}
    </div>
  );
}

export interface CmsColorTokenField<K extends string = string> {
  key: K;
  label: string;
}

export interface CmsContrastCheck {
  label: string;
  ratio: number;
  min: number;
}

export function CmsColorTokenGrid<T extends object>({
  fields,
  values,
  defaults,
  onPatch,
  contrastChecks,
  contrastTitle = "WCAG AA Readability Check",
  contrastSurfaceColor = "var(--brand-limestone-light)",
}: {
  fields: readonly CmsColorTokenField<Extract<keyof T, string>>[];
  values: T;
  defaults: T;
  onPatch: (patch: Partial<T>) => void;
  contrastChecks?: readonly CmsContrastCheck[];
  contrastTitle?: string;
  contrastSurfaceColor?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-3)" }}>
        {fields.map(({ key, label }) => {
          const hexValue = String(values[key] ?? "");
          const validHex = isValidHexColor(hexValue);
          const fallbackHex = String(defaults[key] ?? "");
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
                value={validHex ? hexValue : fallbackHex}
                onChange={(e) => onPatch({ [key]: e.target.value.toUpperCase() } as Partial<T>)}
                style={{ width: "36px", height: "36px", border: "1px solid var(--color-border)", borderRadius: "6px", padding: 0, cursor: "pointer", background: "none" }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--brand-ink)" }}>{label}</div>
                <input
                  aria-label={`${label} hex`}
                  aria-invalid={!validHex}
                  value={hexValue}
                  maxLength={7}
                  onChange={(e) => onPatch({ [key]: e.target.value.toUpperCase() } as Partial<T>)}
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

      {contrastChecks && contrastChecks.length > 0 && (
        <div style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: contrastSurfaceColor }}>
          <strong style={{ fontSize: "12px", display: "block", marginBottom: "8px", color: "var(--brand-ink)" }}>
            {contrastTitle}
          </strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "8px" }}>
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
      )}
    </div>
  );
}
