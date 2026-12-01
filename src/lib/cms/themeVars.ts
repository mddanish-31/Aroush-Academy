import type { CSSProperties } from "react";
import type { DesignTokensConfig } from "@/content/types";
import { DEFAULT_DESIGN_TOKENS } from "./defaults";

const DISPLAY_FONT_STACKS: Record<DesignTokensConfig["displayFont"], string> = {
  fraunces: "var(--font-fraunces), Georgia, serif",
  georgia: "Georgia, \"Times New Roman\", serif",
  manrope: "var(--font-manrope), system-ui, -apple-system, sans-serif",
};

const BODY_FONT_STACKS: Record<DesignTokensConfig["bodyFont"], string> = {
  manrope: "var(--font-manrope), system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
  system: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
  georgia: "Georgia, \"Times New Roman\", serif",
};

export function buildThemeStyle(design?: DesignTokensConfig): CSSProperties | undefined {
  if (!design) return undefined;
  const isDefault =
    design.limestoneLight === DEFAULT_DESIGN_TOKENS.limestoneLight &&
    design.limestone === DEFAULT_DESIGN_TOKENS.limestone &&
    design.limestoneMuted === DEFAULT_DESIGN_TOKENS.limestoneMuted &&
    design.surface === DEFAULT_DESIGN_TOKENS.surface &&
    design.ink === DEFAULT_DESIGN_TOKENS.ink &&
    design.inkMuted === DEFAULT_DESIGN_TOKENS.inkMuted &&
    design.brick === DEFAULT_DESIGN_TOKENS.brick &&
    design.brickHover === DEFAULT_DESIGN_TOKENS.brickHover &&
    design.brickDark === DEFAULT_DESIGN_TOKENS.brickDark &&
    design.sage === DEFAULT_DESIGN_TOKENS.sage &&
    design.sageDark === DEFAULT_DESIGN_TOKENS.sageDark &&
    design.sageDeep === DEFAULT_DESIGN_TOKENS.sageDeep &&
    design.sageLight === DEFAULT_DESIGN_TOKENS.sageLight &&
    design.displayFont === DEFAULT_DESIGN_TOKENS.displayFont &&
    design.bodyFont === DEFAULT_DESIGN_TOKENS.bodyFont &&
    design.fontScale === DEFAULT_DESIGN_TOKENS.fontScale;

  if (isDefault) return undefined;

  const scaleFactor =
    design.fontScale === "compact" ? "15px" : design.fontScale === "comfortable" ? "17px" : undefined;

  return {
    "--brand-limestone-light": design.limestoneLight,
    "--color-bg": design.limestoneLight,
    "--color-page-bg": design.limestoneLight,
    "--brand-limestone": design.limestone,
    "--brand-limestone-strong": design.limestone,
    "--color-border": design.limestone,
    "--color-neutral-light": design.limestone,
    "--color-surface-selected": design.limestone,
    "--brand-limestone-muted": design.limestoneMuted,
    "--color-surface-muted": design.limestoneMuted,
    "--brand-surface": design.surface,
    "--color-surface": design.surface,
    "--brand-ink": design.ink,
    "--color-primary": design.ink,
    "--color-text": design.ink,
    "--sidebar-active-text": design.ink,
    "--brand-ink-muted": design.inkMuted,
    "--color-text-secondary": design.inkMuted,
    "--color-neutral-dark": design.inkMuted,
    "--brand-brick": design.brick,
    "--color-accent": design.brick,
    "--btn-primary-bg": design.brick,
    "--brand-brick-hover": design.brickHover,
    "--brand-brick-active": design.brickHover,
    "--color-accent-hover": design.brickHover,
    "--btn-primary-hover": design.brickHover,
    "--brand-brick-dark": design.brickDark,
    "--brand-sage": design.sage,
    "--brand-sage-dark": design.sageDark,
    "--brand-sage-hover": design.sageDeep,
    "--color-secondary": design.sageDark,
    "--color-secondary-hover": design.sageDeep,
    "--btn-secondary-bg": design.sageDark,
    "--btn-secondary-hover": design.sageDeep,
    "--brand-sage-deep": design.sageDeep,
    "--sidebar-bg": design.sageDeep,
    "--sidebar-text-muted": design.limestone,
    "--sidebar-active-bg": design.limestone,
    "--brand-sage-light": design.sageLight,
    "--font-display": DISPLAY_FONT_STACKS[design.displayFont] ?? DISPLAY_FONT_STACKS.fraunces,
    "--font-body": BODY_FONT_STACKS[design.bodyFont] ?? BODY_FONT_STACKS.manrope,
    "--font-sans": BODY_FONT_STACKS[design.bodyFont] ?? BODY_FONT_STACKS.manrope,
    ...(scaleFactor ? { fontSize: scaleFactor } : {}),
  } as CSSProperties;
}
