# 07 - Wave 2 Deep Dead Code & Duplicate Audit Executive Summary

## Scope & Methodology

This read-only Phase 3 audit re-verified all **33** remaining `REMOVE` candidates (out of 51 original `REMOVE` items, 18 having been deleted in Wave 0) and all **26** `MERGE` candidates from `docs/cleanup-audit/10_FILE_ACTION_MATRIX.csv` using:

- Exact path, module alias (`@/`), route string (`/developer`, `/api/cms/sync`, `/api/admin/developers`, `/terms`, `/api/academic/*`), and symbol usage checks across `src/`, `scripts/`, `docs/`, and root configs (`package.json`, `next.config.ts`, `tsconfig.json`, `drizzle.config.ts`).
- Framework convention checks (Next.js 16 App Router pages, API route handlers, `src/instrumentation.ts`, `src/proxy.ts`).
- Strict isolation checks protecting CMS synchronization architecture, Drizzle schemas/migrations, authentication/authorization, all four user portals, financial/attendance/academic subsystems, and user-created untracked files.

Zero source, configuration, migration, or untracked user files were modified or deleted.

## Verified Candidate Breakdown

### Remaining `REMOVE` Candidates (`33` Audited -> Not All Are Safe to Delete)
- **Confirmed `REMOVE` (`7` files):**
  - `5` unreferenced/obsolete docs artifacts (`docs/audit/contrast-incomplete.md`, `docs/audit/dashboard-axe.md`, `docs/audit/RULES.md`, `docs/audit/raw/axe-audit-results.json`, `docs/backend/implementation-progress.md`).
  - `2` broken scripts (`scripts/verify-auth-profile-browser.mjs`, `scripts/db-test-phase-a.ts`), strictly coupled to updating `package.json:12,33`.
- **Reclassified `KEEP` (`19` files - False Positives for Standalone `REMOVE`):**
  - `16` actively wired modules inside the **protected CMS synchronization & generated pipeline** (`src/instrumentation.ts`, `src/lib/cms/sync/*`, `src/content/generated/*`, `src/generated/cms/sync-manifest.json`, `/api/cms/sync`, `CmsSyncPanel.tsx`).
  - `3` actively imported Demo CMS preview modules (`DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`, `demoClient.ts`) used on `/`, `/faq`, `/privacy`, `/terms`, `/[slug]`, `PublicSiteFrame.tsx`, `CmsWorkspace.tsx`, `CmsAccountTab.tsx`, `enquiry.ts`, and `verify-cms.ts`.
- **Reclassified `MERGE` (`1` file):** `src/app/developer/page.tsx` (`/developer` is targeted by `dashboard/page.tsx:24`, `authTypes.ts:124`, `proxy.ts:12`, `next.config.ts:23`, `store.ts:83`; must be consolidated onto `/cms`, not deleted alone).
- **Held as `INVESTIGATE` (`6` files):** `2` protected user untracked files (`cms-integration-review.txt`, `cms-review.txt`), `2` protected Admin/Auth developer provisioning files (`src/app/api/admin/developers/route.ts`, `src/lib/cms/provision.ts`), `1` dormant CMS-togglable section (`Pricing.tsx` imported by `WebsiteSections.tsx`), and `1` localhost DB CMS seed script (`scripts/cms-initial-content.ts`).

### `MERGE` Candidates (`26` Audited)
- **Confirmed `MERGE` (`18` files):**
  - `7` Oct 26, 2026 audit phase logs (`docs/audit/phase-0-inventory.md` .. `phase-6-cross.md`) archiveable into one summary + `PROGRESS.md` update.
  - `2` low-risk UI/route consolidations (`CmsFooterDesignPanel.tsx` color grid shared with `CmsDesignTab.tsx`; `src/app/terms/page.tsx` shared wrapper with `privacy/page.tsx`).
  - `6` test script/harness consolidations (`cms-sync-driver.mjs`, `cms-sync-http.mjs`, `attendance-integration/{configure-driver,http-server,server}.mjs`, plus wiring/merging `verify-safety.mjs`).
  - `3` protected Academic API routes (`api/academic/{homework,materials,materials/[id]/download}/route.ts`) sharing auth/error/FormData helper with `api/academic/route.ts` (requires explicit Academic Portal approval).
- **Reclassified `KEEP` (`4` files):** `src/lib/auth/authGuard.ts` (isomorphic guard needed outside `"server-only"` `profile.ts`), `src/lib/cms/publicContent.ts` (clean 22-line SSR DB-vs-fallback facade for 8 public routes), `src/lib/cms/pagesMapper.ts` (coupled to protected `syncService.ts`), and `scripts/verify-browser-qa-flows.ts` (`package.json:23`, covers unique StudyMaterials + modal viewport checks).
- **Held as `INVESTIGATE` (`4` files):** `src/content/{hero,landing,site}.ts` and `src/lib/cms/defaults.ts` (content baseline drift & legacy CMS hydration).

## Key High-Risk Findings

1. **Piecemeal removal breaks the build:** Removing `src/content/generated/*`, `DemoPageClientGate.tsx`, `DemoHomeRenderer.tsx`, `Pricing.tsx`, or `src/app/developer/page.tsx` alone immediately breaks TypeScript/Next.js compilation or post-login developer routing.
2. **CMS synchronization is protected and internally coupled:** Removing the 16 `sync/*` / `generated/*` / `instrumentation.ts` / `/api/cms/sync` / `CmsSyncPanel.tsx` files must only occur as an explicitly approved, atomic CMS architecture wave (never partially).
3. **Auth/Admin isolation boundaries:** `authGuard.ts` must never be merged into `"server-only"` `profile.ts`, and `POST /api/admin/developers` requires an explicit admin/security decision before removal or UI exposure.

## Next Action

All 7 audit deliverables reside under `docs/cleanup-wave-2/`. **No code or existing files were altered.** Awaiting explicit user approval on which items from `05_SAFE_EXECUTION_ORDER.md` and `06_APPROVAL_REQUIRED.md` to execute next.
