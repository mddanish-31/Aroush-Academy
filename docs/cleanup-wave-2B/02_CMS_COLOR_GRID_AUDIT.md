# 02 - Candidate B: CMS Color Grid Audit

*(Note: Both files reside under `src/components/cms/sections/`, not `src/components/cms/` directly.)*

## 1. Files Inspected

- `src/components/cms/sections/CmsFooterDesignPanel.tsx` (`162` lines, `7,518` B)
- `src/components/cms/sections/CmsDesignTab.tsx` (`406` lines, `18,911` B)
- Related CMS files checked: `src/components/cms/CmsPrimitives.tsx` (`452` lines), `src/components/cms/sections/CmsFooterManager.tsx` (`1,025` lines), `src/components/cms/CmsWorkspace.tsx` (`1,315` lines), `src/lib/cms/contrast.ts` (`29` lines), `src/lib/cms/content.ts` (`389-460`), `src/lib/cms/themeVars.ts` (`87` lines), `scripts/verify-cms.ts` (`342-390`).

## 2. Side-by-Side Comparison of Duplicated UI & Logic

| Aspect | `CmsFooterDesignPanel.tsx` | `CmsDesignTab.tsx` (`subTab === "theme"`) | Exact Equivalence? |
|---|---|---|---|
| **Color token schema** | `FOOTER_COLOR_FIELDS` (`9` keys of `FooterDesignConfig`, `L10-L20`) | `COLOR_FIELDS` (`13` keys of `DesignTokensConfig`, `L13-L27`) | Shared `{ key: string; label: string }[]` data structure |
| **Reset button** | `onChange({ ...DEFAULT_FOOTER_DESIGN })` (`L48`) | `setDesign(DEFAULT_DESIGN_TOKENS)` merging into `site.design` (`L56-L64, L294`; also resets `displayFont`/`bodyFont`/`fontScale`) | Keep reset handler prop or card header in parent so behavior stays unchanged |
| **Swatch card loop** | `L57-L107` (`51` lines) | `L300-L350` (`51` lines) | Identical state/DOM/event handlers modulo grid `min()` guard |
| **Swatch container grid CSS** | `repeat(auto-fit, minmax(min(100%, 220px), 1fr))` (`L57`) | `repeat(auto-fit, minmax(220px, 1fr))` (`L300`) | Using `min(100%, 220px)` is strictly safer on narrow viewports (<240px) |
| **Color picker + hex validation** | `hexValue = String(design[key])`, `validHex = isValidHexColor(hexValue)`, `onChange -> e.target.value.toUpperCase()`, `aria-label={label}`, `aria-label="${label} hex"`, `aria-invalid={!validHex}`, `maxLength={7}`, `<div role="alert">Use valid #RRGGBB hex</div>` | Identical JSX, styles, validation, `aria-*` attributes, `maxLength={7}`, and alert banner (`L301-L349`) | **100% identical behavior** |
| **WCAG contrast block** | `L33-L38, L109-L123`: computes 4 `contrastRatioHex(fg, bg)` pairs (`min: 4.5`), renders bordered box titled `"Footer Contrast Readability Check (WCAG AA 4.5:1)"` with `backgroundColor: "var(--brand-limestone-light)"` and `grid` `min(100%, 210px)` | `L281-L286, L352-L364`: computes 4 `contrastRatioHex(fg, bg)` pairs (`min: 4.5`), renders bordered box titled `"WCAG AA Readability Check"` with `backgroundColor: "var(--color-surface)"` and `grid` `210px` | **100% identical logic**, tiny styling/title difference configurable via props |
| **Non-color controls below grid** | `Footer Typography Pairing`, `Vertical Spacing Density`, `Column Alignment` (`L125-L158`) | `Typography & Font Pairings` card (`displayFont`, `bodyFont`, `fontScale`, `L367-L403`) + `"branding"` / `"media"` subtabs (`L66-L279`) | Separate section cards owned by each parent component |

## 3. Persistence, Validation & Accessibility Check

- **Draft/Publish/Validation:** `src/lib/cms/content.ts:389-406` validates all `9` hex keys on `footer.design`, and `content.ts:438-457` validates all `13` hex keys on `site.design` using `isValidHexColor`. Both panels patch strings via `.toUpperCase()` synchronously into `draft` without altering JSON keys, types, or `save`/`publish` flows.
- **Live Website Theme Application:** `src/lib/cms/themeVars.ts` consumes `site.design`, while `Footer.tsx` consumes `footer.design`. Changing only how the CMS editor renders color-picker cards leaves rendered CSS variables and saved JSON completely untouched.
- **Accessibility & Keyboard:** Preserving native `<input type="color" aria-label={label} />`, text `<input aria-label="${label} hex" aria-invalid={!validHex} />`, and `<div role="alert">` maintains identical screen-reader announcements, keyboard tab order, and focus visibility.
- **Responsive Overflow:** Using `minmax(min(100%, 220px), 1fr)` (for color cards) and `minmax(min(100%, 210px), 1fr)` (for contrast checks) fixes potential sub-240px column overflow in `CmsDesignTab` with zero visual change on desktop.

## 4. Parent Call Sites & Test Dependencies (`scripts/verify-cms.ts` Trap!)

- `CmsDesignTab` is imported statically by `src/components/cms/CmsWorkspace.tsx:56` and rendered at `L1253-L1261`.
- `CmsFooterDesignPanel` is imported statically by `src/components/cms/sections/CmsFooterManager.tsx:54` and rendered at `L1018-L1021`.
- **`scripts/verify-cms.ts:344, 353, 357` explicitly reads:**
  - `src/components/cms/CmsPrimitives.tsx`
  - `src/components/cms/sections/CmsFooterDesignPanel.tsx`
  - `src/components/cms/sections/CmsDesignTab.tsx`
  It checks every file in `cmsDirFiles` for zero em/en dashes, zero emojis, and zero code comments (`L384-L390`).
  - **Implication:** Keep both `CmsFooterDesignPanel.tsx` and `CmsDesignTab.tsx` on disk (each still owns its distinct settings below the color grid!) and add shared `<CmsColorTokenGrid>` (plus contrast check props or helper `<CmsContrastCheckPanel>`) inside `src/components/cms/CmsPrimitives.tsx`. All three edited files remain comment-free and free of em/en dashes.

## 5. Consolidation Worthiness Assessment & Recommendation

- **Recommended action:** **`MERGE` (High Confidence, Low Risk)**
- **Target abstraction:** Add `CmsColorTokenGrid` (and optional contrast check list props, or `CmsContrastSummary`) in `src/components/cms/CmsPrimitives.tsx` (`"use client"` module already imported by `14` CMS components including both `CmsFooterDesignPanel.tsx:8` and `CmsDesignTab.tsx:11`).
- **Expected reduction:** Replaces ~`125` lines of duplicated color-grid + contrast-panel JSX/validation across both files with a ~`55`-line reusable component inside `CmsPrimitives.tsx` (~`70` net lines eliminated), prevents future UI/a11y divergence between page theme tokens and footer theme tokens, and carries zero impact on CMS sync, DB persistence, or routing.
