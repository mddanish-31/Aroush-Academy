# 05 - Approval Required Before Wave 2B Execution

No changes have been applied in this read-only audit. Please indicate explicit approval for either or both items below before implementation begins:

## 1. Candidate B - CMS Color Grid Consolidation (`MERGE` Recommended)
- **Approve creating shared `<CmsColorTokenGrid>` in `src/components/cms/CmsPrimitives.tsx` and refactoring `CmsDesignTab.tsx` and `CmsFooterDesignPanel.tsx`?**
- Touches only 3 CMS UI files (`CmsPrimitives.tsx`, `CmsDesignTab.tsx`, `CmsFooterDesignPanel.tsx`); zero database, API, persistence, or CMS sync modifications.

## 2. Candidate A - Terms and Privacy Wrapper Consolidation (`KEEP` Recommended)
- **Confirm whether to `KEEP` `src/app/terms/page.tsx` and `src/app/privacy/page.tsx` separate as audited (`40`L each), OR approve extracting `src/components/common/SystemLegalPage.tsx`?**

## Explicit Non-Approval Boundaries (Remain Frozen)
- No CMS sync (`src/lib/cms/sync/*`, `src/instrumentation.ts`, `src/content/generated/*`) modifications.
- No DB schema, migration, seed, auth, academic, finance, or portal refactors (`DashboardShell.tsx`, `DirectoryModule.tsx`, `/developer`, `Pricing.tsx`).
- No edits to user-owned untracked files (`cms-integration-review.txt`, `cms-review.txt`) or previous cleanup report directories (`docs/cleanup-*`).
