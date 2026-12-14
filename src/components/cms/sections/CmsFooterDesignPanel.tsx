"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import type { FooterDesignConfig } from "@/content/types";
import { contrastRatioHex } from "@/lib/cms/contrast";
import { DEFAULT_FOOTER_DESIGN } from "@/lib/cms/defaults";
import { CmsCard, CmsColorTokenGrid, CmsField, cmsInputStyle } from "../CmsPrimitives";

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
        <CmsColorTokenGrid
          fields={FOOTER_COLOR_FIELDS}
          values={design}
          defaults={DEFAULT_FOOTER_DESIGN}
          onPatch={patchDesign}
          contrastChecks={contrastChecks}
          contrastTitle="Footer Contrast Readability Check (WCAG AA 4.5:1)"
          contrastSurfaceColor="var(--brand-limestone-light)"
        />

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
