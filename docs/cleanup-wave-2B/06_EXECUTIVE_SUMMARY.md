# 06 - Wave 2B Read-Only Consolidation Audit Executive Summary

## Verdict Overview

| Candidate | Audited Files | Genuine Duplication? | Worth Consolidating Now? | Recommendation | Risk |
|---|---|---|---|---|---|
| **A. Terms & Privacy Pages** | `src/app/terms/page.tsx` (`40`L), `src/app/privacy/page.tsx` (`40`L) | Yes (structural App Router wrapper), ~92% identical aside from `slug`, SEO defaults, and canonical path | **Low ROI (~10 net lines saved across a 3rd file)** | **`KEEP`** (defer unless a 3rd system legal route is introduced) | Low |
| **B. CMS Color Grid** | `src/components/cms/sections/CmsFooterDesignPanel.tsx` (`162`L), `src/components/cms/sections/CmsDesignTab.tsx` (`406`L), `src/components/cms/CmsPrimitives.tsx` (`452`L) | **Yes** (~`125` lines of identical hex swatch inputs, color pickers, `#RRGGBB` alerts, and WCAG contrast boxes) | **Yes (~`70` net lines removed + shared `min(100%, 220px)` responsiveness)** | **`MERGE`** via `<CmsColorTokenGrid>` in `CmsPrimitives.tsx` | Low |

## Key Findings

1. **Candidate A (`terms` & `privacy`) math & Next.js boundary:** Because App Router mandates independent `page.tsx` files (`export async function generateMetadata()` per route, distinct `/terms` & `/privacy` URLs in `sitemap.ts` and `store.ts`), and because `MaintenanceGate` requires server-only imports + `<Suspense>` (unlike client-imported `CmsPageRenderer.tsx`), consolidating saves only ~10 net lines while creating an extra file. `KEEP` avoids unnecessary indirection.
2. **Candidate B (`CmsFooterDesignPanel` & `CmsDesignTab`) shared behavior verified:** Both color grids bind identically (`isValidHexColor`, uppercase `maxLength={7}` text input + `<input type="color">`, `aria-label`, `aria-invalid`, `role="alert"`, `contrastRatioHex` 4.5:1 summary). Extracting `<CmsColorTokenGrid>` into `src/components/cms/CmsPrimitives.tsx` preserves both files on disk (critical because `scripts/verify-cms.ts:353, 357` reads both files directly) and keeps reset semantics (`DEFAULT_DESIGN_TOKENS` vs `DEFAULT_FOOTER_DESIGN`) and non-color controls untouched.
3. **Untouched Repository:** Zero source, config, test, migration, or untracked user files were modified or staged during this audit. Only `docs/cleanup-wave-2B/` reports were created.
