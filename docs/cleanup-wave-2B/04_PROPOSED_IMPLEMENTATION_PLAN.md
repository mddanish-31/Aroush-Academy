# 04 - Proposed Implementation Plan (Pending Explicit Approval)

No files outside `docs/cleanup-wave-2B/` have been edited in this audit. Below are the exact, scoped implementation plans should the user approve either or both candidates.

## Plan A: Candidate B - CMS Color Grid Consolidation (**Recommended for Execution**)

### Scope & Target Files
Modify **3 files only** (zero file deletions, zero API/schema/sync changes):
1. `src/components/cms/CmsPrimitives.tsx`
2. `src/components/cms/sections/CmsDesignTab.tsx`
3. `src/components/cms/sections/CmsFooterDesignPanel.tsx`

### Concrete Design
Add a typed generic primitive (and contrast check block) to `src/components/cms/CmsPrimitives.tsx`:

```ts
export interface CmsColorField<K extends string = string> {
  key: K;
  label: string;
}

export interface CmsContrastCheck {
  label: string;
  ratio: number;
  min: number;
}
```

Add `CmsColorTokenGrid<T extends Record<string, unknown>>` accepting:
- `fields: readonly CmsColorField<Extract<keyof T, string>>[]`
- `values: T`
- `defaults: T`
- `onPatch: (patch: Partial<T>) => void`
- `contrastChecks?: readonly CmsContrastCheck[]`
- `contrastTitle?: string`
- `contrastSurfaceColor?: string`

Behavior inside `CmsColorTokenGrid`:
- Renders `repeat(auto-fit, minmax(min(100%, 220px), 1fr))` color-swatch cards with `isValidHexColor`, `type="color"`, uppercase `maxLength={7}` hex text `<input>`, identical `aria-label`s, `aria-invalid={!validHex}`, and `<div role="alert">Use valid #RRGGBB hex</div>`.
- Renders the WCAG contrast summary box below when `contrastChecks` is provided (defaulting grid to `repeat(auto-fit, minmax(min(100%, 210px), 1fr))`).

Consumer updates:
- **`CmsFooterDesignPanel.tsx`:** Keep `CmsCard` header (`"Reset Terracotta Palette"` button) and the 3 footer select controls (`typography`, `spacing`, `alignment`); replace lines `57-123` with `<CmsColorTokenGrid ... />`.
- **`CmsDesignTab.tsx`:** Keep `"branding"` and `"media"` subtabs, `"Reset Default Palette"` button (`setDesign(DEFAULT_DESIGN_TOKENS)`), and `"Typography & Font Pairings"` card; replace lines `300-364` with `<CmsColorTokenGrid ... contrastSurfaceColor="var(--color-surface)" />`.
- Enforce zero comments, zero em/en dashes, and zero emojis across all 3 files.

### Verification Plan for Candidate B
1. `npm run typecheck`
2. `npm run lint`
3. `npm run test:content`
4. `npm run test:contrast`
5. `npm run test:safety`
6. `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts` (explicitly tests all 3 edited files)
7. `npm run cms:sync:verify`
8. `npm run build`

---

## Plan B: Candidate A - Terms and Privacy Wrapper Consolidation (**`KEEP` Recommended; Optional Plan Below**)

If the user still prefers consolidating `src/app/terms/page.tsx` and `src/app/privacy/page.tsx` (for example ahead of adding more static system legal routes):

### Scope & Target Files
Modify/create **3 files**:
1. **Create:** `src/components/common/SystemLegalPage.tsx` (server-only component module: NOT `"use client"` and NOT inside `CmsPageRenderer.tsx`).
   - Exports `buildSystemLegalMetadata({ slug, fallbackTitle, fallbackDescription }): Promise<Metadata>`
   - Exports async RSC `SystemLegalPage({ slug, loadingLabel }): JSX` containing `<Suspense fallback={...}>` + inner async server component rendering `<MaintenanceGate>` and server/demo `<CmsPageRenderer>` vs `<DemoPageClientGate>`.
2. **Modify:** `src/app/terms/page.tsx` (keep `export async function generateMetadata()` delegating to `buildSystemLegalMetadata`, and `export default function TermsPage()` returning `<SystemLegalPage slug="terms" />`).
3. **Modify:** `src/app/privacy/page.tsx` (keep `export async function generateMetadata()` delegating to `buildSystemLegalMetadata`, and `export default function PrivacyPage()` returning `<SystemLegalPage slug="privacy" />`).

### Verification Plan for Candidate A (If Approved)
1. `npm run typecheck`
2. `npm run lint`
3. `npm run test:content`
4. `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts`
5. `npm run build` (confirm `○ /privacy` and `○ /terms` still prerender cleanly with zero Cache Components errors and distinct `<title>`, `<meta name="description">`, and `<link rel="canonical">` tags).

## Execution Risk Summary

| Candidate | Recommendation | Net Lines Saved | Risk Level | Rationale |
|---|---|---:|---|---|
| **B. CMS Color Grid** | **Approve & Execute (`MERGE`)** | ~`70` L | **Low** | Deduplicates 125+ lines of interactive swatch/validation/contrast UI, fixes mobile `min(100%, 220px)` width guard in `CmsDesignTab`, preserves all 3 files & persistence behavior |
| **A. Terms & Privacy** | **`KEEP` (Do Not Force Merge)** | ~`10` L | **Low** | Only 80L across 2 standalone Next.js routes; adding a 3rd server file saves ~10 lines while adding indirection |
