# Behaviour Preservation Verification

## Visual Structure and Styling

- **Outer container**: `CmsColorTokenGrid` renders `<div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>`, matching `CmsFooterDesignPanel` spacing while replacing the previous `marginBottom: "var(--space-5)"` on the grid in `CmsDesignTab` with an equivalent flex gap between the grid and the contrast box.
- **Responsive grids**: Both the swatch grid (`repeat(auto-fit, minmax(min(100%, 220px), 1fr))`) and contrast grid (`repeat(auto-fit, minmax(min(100%, 210px), 1fr))`) preserve exact desktop breakpoints while extending the `min(100%, ...)` mobile narrow-container overflow protection to `CmsDesignTab`.
- **Card borders and inputs**: Each color card keeps `var(--color-border)` vs `var(--color-danger)` border toggling, `var(--brand-limestone-light)` background, `36px x 36px` native color input, and monospace `maxLength={7}` hex text input styled with `cmsInputStyle`.
- **Contrast summary box**: Preserves per-consumer surface background (`var(--brand-limestone-light)` in `CmsFooterDesignPanel` and `var(--color-surface)` in `CmsDesignTab`), heading label (`"Footer Contrast Readability Check (WCAG AA 4.5:1)"` vs `"WCAG AA Readability Check"`), and `var(--color-success)` (`Pass`) / `var(--color-danger)` (`Low contrast`) formatting (`{check.ratio.toFixed(2)}:1`).

## Accessibility and Validation

- Native color picker preserves `aria-label={label}`.
- Hex text input preserves `aria-label={`${label} hex`}`, `aria-invalid={!validHex}`, and `maxLength={7}`.
- Invalid hex feedback preserves `<div role="alert">Use valid #RRGGBB hex</div>` rendered when `!isValidHexColor(hexValue)`.
- Native color picker `value` continues falling back to `String(defaults[key] ?? "")` when `hexValue` is temporarily invalid so the browser `<input type="color">` never receives an invalid color value.
- All hex edits continue normalizing input to uppercase via `.toUpperCase()`.

## State Ownership and Reset Behaviour

- **Footer Design (`CmsFooterDesignPanel.tsx`)**:
  - Still owns `FOOTER_COLOR_FIELDS`, `contrastChecks` (`contrastRatioHex`), `patchDesign`, `"Reset Terracotta Palette"` action resetting to `{ ...DEFAULT_FOOTER_DESIGN }`, and the 3 footer select controls (`typography`, `spacing`, `alignment`).
  - Consumer file remains exported and intact for `CmsFooterManager` and `scripts/verify-cms.ts`.
- **Site Design (`CmsDesignTab.tsx`)**:
  - Still owns `COLOR_FIELDS`, `contrastChecks` (`contrastRatioHex`), `setDesign`, `"Reset Default Palette"` resetting to `DEFAULT_DESIGN_TOKENS` (including font pairing tokens), `"branding"` / `"media"` logo upload sections, and `"Typography & Font Pairings"` card.
  - Consumer file remains exported and intact for `CmsWorkspace` and `scripts/verify-cms.ts`.

## Persistence and Serialization

- Both `patchDesign` and `setDesign` still receive partial `{ [key]: upperCaseHex }` objects of the exact domain type (`Partial<FooterDesignConfig>` and `Partial<DesignTokensConfig>`).
- Zero changes to CMS serialization, Zod/runtime validation, draft/publish storage, or sync pipelines.
