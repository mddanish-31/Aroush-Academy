"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import type { FooterDesignConfig } from "@/content/types";
import { contrastRatioHex, isValidHexColor } from "@/lib/cms/contrast";
import { DEFAULT_FOOTER_DESIGN } from "@/lib/cms/defaults";
import { CmsCard, CmsField, cmsInputStyle } from "../CmsPrimitives";

const FOOTER_COLOR_FIELDS: { key: keyof FooterDesignConfig; label: string }[] = [
  { key: "bgColor", label: "Footer Background (Terracotta)" },
  { key: "illustrationBgColor", label: "Illustration Band Background" },
  { key: "textColor", label: "Primary Text & Headings" },
  { key: "secondaryTextColor", label: "Secondary Links & Meta Text" },
  { key: "socialBgColor", label: "Social Icon Circle Background" },
  { key: "socialFgColor", label: "Social Icon Foreground" },
  { key: "buttonBgColor", label: "CTA Button Background" },
  { key: "buttonTextColor", label: "CTA Button Text" },
  { key: "borderColor", label: "Dividers, Underlines & Badge Border" },
];

export function CmsFooterDesignPanel({
  design,
  onChange,
}: {
  design: FooterDesignConfig;
  onChange: (next: FooterDesignConfig) => void;
}) {
  function patchDesign(patch: Partial<FooterDesignConfig>) {
    onChange({ ...design, ...patch });
  }

  const contrastChecks = [
    { label: "Primary Text on Footer Bg", ratio: contrastRatioHex(design.textColor, design.bgColor), min: 4.5 },
    { label: "Secondary Text on Footer Bg", ratio: contrastRatioHex(design.secondaryTextColor, design.bgColor), min: 4.5 },
    { label: "CTA Text on CTA Button", ratio: contrastRatioHex(design.buttonTextColor, design.buttonBgColor), min: 4.5 },
    { label: "Social Icon on Social Circle", ratio: contrastRatioHex(design.socialFgColor, design.socialBgColor), min: 4.5 },
  ];

  return (
    <CmsCard
      title="G. Footer Appearance & Colour Controls"
      subtitle="Default palette: Warm Ivory (#F5F1E8), Terracotta (#A9573B), Deep Espresso (#321B12), Warm Brown (#765747), Soft Beige (#DCCDBB)."
      action={
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onChange({ ...DEFAULT_FOOTER_DESIGN })}
          style={{ fontSize: "var(--text-xs)" }}
        >
          <RotateCcw size={13} />
          <span>Reset Terracotta Palette</span>
        </button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-3)" }}>
          {FOOTER_COLOR_FIELDS.map(({ key, label }) => {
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
                  value={validHex ? hexValue : String(DEFAULT_FOOTER_DESIGN[key])}
                  onChange={(e) => patchDesign({ [key]: e.target.value.toUpperCase() })}
                  style={{ width: "36px", height: "36px", border: "1px solid var(--color-border)", borderRadius: "6px", padding: 0, cursor: "pointer", background: "none" }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--brand-ink)" }}>{label}</div>
                  <input
                    aria-label={`${label} hex`}
                    aria-invalid={!validHex}
                    value={hexValue}
                    maxLength={7}
                    onChange={(e) => patchDesign({ [key]: e.target.value.toUpperCase() })}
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

        <div style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)" }}>
          <strong style={{ fontSize: "12px", display: "block", marginBottom: "8px", color: "var(--brand-ink)" }}>
            Footer Contrast Readability Check (WCAG AA 4.5:1)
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

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "var(--space-4)" }}>
          <CmsField label="Footer Typography Pairing">
            <select
              value={design.typography}
              onChange={(e) => patchDesign({ typography: e.target.value as FooterDesignConfig["typography"] })}
              style={cmsInputStyle}
            >
              <option value="default">Default (Editorial Headings + Clean Body)</option>
              <option value="sans">Modern Sans (Manrope Headings &amp; Body)</option>
              <option value="serif">Editorial Serif (Fraunces Headings)</option>
            </select>
          </CmsField>
          <CmsField label="Vertical Spacing Density">
            <select
              value={design.spacing}
              onChange={(e) => patchDesign({ spacing: e.target.value as FooterDesignConfig["spacing"] })}
              style={cmsInputStyle}
            >
              <option value="compact">Compact</option>
              <option value="default">Default Balanced</option>
              <option value="spacious">Spacious</option>
            </select>
          </CmsField>
          <CmsField label="Column Alignment">
            <select
              value={design.alignment}
              onChange={(e) => patchDesign({ alignment: e.target.value as FooterDesignConfig["alignment"] })}
              style={cmsInputStyle}
            >
              <option value="default">3-Column Split (Left / Centre / Right)</option>
              <option value="centered">Single-Column Centered Stack</option>
            </select>
          </CmsField>
        </div>
      </div>
    </CmsCard>
  );
}
