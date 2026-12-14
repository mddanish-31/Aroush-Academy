# 02 - Verification of All 26 MERGE Candidates

This report verifies every `MERGE` candidate in `docs/cleanup-audit/10_FILE_ACTION_MATRIX.csv` (26 files total) against actual source imports, runtime call sites, tests, and Phase 3 mandatory protected areas.

## Summary Counts (26 MERGE Candidates)

| Verified Verdict | Count | Scope / Rationale |
|---|---:|---|
| `MERGE` | 18 | 7 historical audit logs + 6 test harness/script consolidations + 1 footer color grid + 1 legal SSR route pair + 3 protected academic API routes (gated on Academic/API approval) |
| `KEEP` | 4 | `verify-browser-qa-flows.ts`, `authGuard.ts` (false positive), `publicContent.ts` (false positive), `pagesMapper.ts` (coupled to protected `syncService.ts`) |
| `INVESTIGATE` | 4 | `src/content/{hero,landing,site}.ts` and `src/lib/cms/defaults.ts` (content baseline drift & protected CMS defaults) |

---

## Group A: Historical Audit Phase Logs (Safe Documentation Consolidation) (7 Files)

1. `docs/audit/phase-0-inventory.md` (`206` lines, `20,862` B)
2. `docs/audit/phase-1-public.md` (`109` lines, `10,467` B)
3. `docs/audit/phase-2-auth.md` (`137` lines, `11,979` B)
4. `docs/audit/phase-3-setup.md` (`122` lines, `10,845` B)
5. `docs/audit/phase-4-learning.md` (`145` lines, `13,845` B)
6. `docs/audit/phase-5-money-admin.md` (`192` lines, `17,382` B)
7. `docs/audit/phase-6-cross.md` (`188` lines, `12,642` B)

- **Current purpose:** Chronological Oct 26, 2026 phase audit scratch logs totaling `1,099` lines across 7 files.
- **Import/reference evidence:** Referenced only by `docs/audit/PROGRESS.md:3-9`. Zero imports in `src/`, `scripts/`, or configs (`phase-6-cross.md:10` references `docs/audit/raw/axe-audit-results.json`).
- **Runtime usage evidence:** Static markdown archive only.
- **Dependencies:** `docs/audit/PROGRESS.md` (update checklist links when merging) and `docs/audit/raw/axe-audit-results.json`.
- **Risk level:** Low.
- **Recommended action:** `MERGE` (into a single concise archive file alongside `docs/audit/AUDIT_REPORT.md` + update `PROGRESS.md`)
- **Reason for the decision:** Already summarized in `docs/audit/AUDIT_REPORT.md`; safe to consolidate with zero build or runtime impact once doc cleanup is approved.

---

## Group B: UI & Public Route Consolidations (`MERGE`) (2 Files)

### 8. `src/components/cms/sections/CmsFooterDesignPanel.tsx` (`162` lines, `7,518` B)
- **Current purpose:** Renders Footer Appearance & Colour Controls (9 `#RRGGBB` hex inputs + native color pickers + 4 WCAG AA contrast checks).
- **Import/reference evidence:** Imported by `src/components/cms/sections/CmsFooterManager.tsx:54,1018`; checked for em/en dashes and comments by `scripts/verify-cms.ts:353`.
- **Runtime usage evidence:** Rendered in the CMS Footer Manager Design tab. Duplicates the identical color-picker + hex validation + WCAG AA readability block implemented in `src/components/cms/sections/CmsDesignTab.tsx:281-364`.
- **Dependencies:** `CmsFooterManager.tsx`, `CmsDesignTab.tsx`, `CmsPrimitives.tsx` (ideal target for shared `<CmsColorTokenGrid>`), `scripts/verify-cms.ts`. Note: does NOT touch protected CMS sync architecture.
- **Risk level:** Low.
- **Recommended action:** `MERGE` (extract shared `<CmsColorTokenGrid>` into `CmsPrimitives.tsx` reused by both `CmsFooterDesignPanel` and `CmsDesignTab`, or fold cleanly without breaking `verify-cms.ts` file list or check)
- **Reason for the decision:** Eliminates duplicated color swatch and contrast check UI cleanly without touching CMS persistence or sync. (Wait: verify `scripts/verify-cms.ts:353` before removing the file itself, or keep `CmsFooterDesignPanel.tsx` as a thin wrapper calling shared `<CmsColorTokenGrid>`.)

### 9. `src/app/terms/page.tsx` (`40` lines, `1,550` B)
- **Current purpose:** App Router SSR page for `/terms` reading CMS `"terms"` page with `DEFAULT_SYSTEM_PAGES` fallback and `DemoPageClientGate`.
- **Import/reference evidence:** Route `/terms` linked in `sitemap.ts:39`, `Footer.tsx:454`, `store.ts:80`, and verified by `scripts/verify-cms.ts` and `scripts/qa-browser.mjs`. Zero module imports of `terms/page.tsx`.
- **Runtime usage evidence:** Next.js static/SSR route `/terms`. Nearly line-for-line identical to `src/app/privacy/page.tsx` (`40` lines) modulo `"terms"` vs `"privacy"` slug, fallback SEO title/description, and canonical path.
- **Dependencies:** `src/app/privacy/page.tsx`, `src/components/common/CmsPageRenderer.tsx`, `DemoPageClientGate.tsx`, `MaintenanceView.tsx`, `publicContent.ts`, `DEFAULT_SYSTEM_PAGES`.
- **Risk level:** Low.
- **Recommended action:** `MERGE` (share a `<SystemLegalPageView slug="..." />` + `buildLegalMetadata(slug, ...)` helper across `terms/page.tsx` and `privacy/page.tsx` while preserving both Next.js App Router route files)
- **Reason for the decision:** Both Next.js `page.tsx` files must exist for routing, so "merge" means extracting the duplicate 40-line wrapper logic into one shared component/metadata helper.

---

## Group C: Test Harnesses & Scripts (`MERGE` vs `KEEP`) (7 Files)

### 10. `scripts/cms-sync-driver.mjs` (`30` lines, `1,253` B)
### 11. `scripts/attendance-integration/configure-driver.mjs` (`30` lines, `1,414` B)
- **Current purpose:** Both configure `@neondatabase/serverless` `neonConfig` WebSocket proxy (`wsProxy`, `useSecureWebSocket = false`, `pipelineConnect = false`, `poolQueryViaFetch = false`) inside spawned integration servers.
- **Import/reference evidence:** `cms-sync-driver.mjs` imported by `cms-sync-http.mjs:3` and `verify-cms-sync.mjs:112,252`; `configure-driver.mjs` imported by `attendance-integration/http-server.mjs:3` and `attendance-integration/server.mjs:67`.
- **Runtime usage evidence:** Used in `--import` `NODE_OPTIONS` during `npm run test:cms-sync` (`verify-cms-sync.mjs`) and `npm run test:attendance-postgres`. (`configure-driver.mjs` adds deterministic `Date` clock override; `cms-sync-driver.mjs` adds `dbMode: "unset" | "unreachable"` simulation.)
- **Dependencies:** `verify-cms-sync.mjs`, `verify-attendance-postgres.mjs`, `http-server.mjs`, `cms-sync-http.mjs`.
- **Risk level:** Medium (touches integration harness for Postgres + attendance + CMS tests).
- **Recommended action:** `MERGE` (share parameterized Neon WS helper with optional `clock`/`dbMode` config under explicit test-infra approval)
- **Reason for the decision:** Clear copy-paste overlap between the two `--import` driver bootstrap scripts; requires testing both `test:cms-sync` and `test:attendance-postgres` after consolidating.

### 12. `scripts/cms-sync-http.mjs` (`24` lines, `690` B)
### 13. `scripts/attendance-integration/http-server.mjs` (`24` lines, `722` B)
- **Current purpose:** Both launch an embedded `next({ dev: true, webpack: true, ... })` HTTP server on `127.0.0.1` and log a readiness marker (`CMS_LOCAL_READY` vs `ATTENDANCE_LOCAL_READY`).
- **Import/reference evidence:** `cms-sync-http.mjs` spawned by `verify-cms-sync.mjs:121`; `http-server.mjs` spawned by `attendance-integration/server.mjs:49`.
- **Runtime usage evidence:** Active test harness child processes for `test:cms-sync` and `test:attendance-postgres`.
- **Dependencies:** Same as driver scripts (`10` and `11`).
- **Risk level:** Medium.
- **Recommended action:** `MERGE` (merge into one shared test HTTP launcher accepting driver/ready-marker args or env vars, with explicit test-infra approval)
- **Reason for the decision:** Literal 24-line near-identical duplicate differing by 2 strings.

### 14. `scripts/attendance-integration/server.mjs` (`102` lines, `4,707` B)
- **Current purpose:** Copies `src/` + `package.json` + `tsconfig.json` into temporary workspace (handling Windows `EPERM` fallback) and spawns `http-server.mjs` for `verify-attendance-postgres.mjs`.
- **Import/reference evidence:** Imported by `scripts/verify-attendance-postgres.mjs` (relative); workspace copy + `next.config.mjs` generation is duplicated in `scripts/verify-cms-sync.mjs:24-66`.
- **Runtime usage evidence:** Core harness for `npm run test:attendance-postgres`.
- **Dependencies:** `attendance-integration/runtime.mjs`, `http-server.mjs`, `configure-driver.mjs`, `verify-cms-sync.mjs`.
- **Risk level:** Medium.
- **Recommended action:** `MERGE` (share temp Next workspace preparation helper with `verify-cms-sync.mjs` when updating test harnesses)
- **Reason for the decision:** Both harnesses maintain duplicate Windows junction `EPERM` fallback and `next.config.mjs` temp-dir generators.

### 15. `scripts/verify-safety.mjs` (`19` lines, `1,302` B)
- **Current purpose:** Unit test verifying `sameOrigin()` and `readJsonBounded()` from `src/lib/auth/requestSafety.ts`.
- **Import/reference evidence:** `0` references in `package.json`, `src/`, or other `scripts/`.
- **Runtime usage evidence:** Passes cleanly via `node --import tsx scripts/verify-safety.mjs`.
- **Dependencies:** `next/server`, `src/lib/auth/requestSafety.ts` (note: fails under bare `node` without `--import tsx` because `requestSafety.ts` imports `next/server`).
- **Risk level:** Low.
- **Recommended action:** `MERGE` (either append to `test:auth-profiles` chain / auth safety checks or expose as `npm run test:safety` using `tsx`, AND extend it to test `readJsonRecord()` added in Wave 1)
- **Reason for the decision:** Active working security test that is currently invisible to CI/`package.json` scripts.

### 16. `scripts/verify-browser-qa-flows.ts` (`661` lines, `27,219` B)
- **Current purpose:** Pure-JS QA workflow simulation suite wired to `package.json:23` (`"test:browser-qa"`), executing 15 checks covering fees, demo study materials visibility, central audit log redaction/phone masking, and modal responsiveness.
- **Import/reference evidence:** `package.json:23` and `docs/CONTEXT.md:48`.
- **Runtime usage evidence:** Passes `15/15` checks offline (`npm run test:browser-qa`). While checks 1-8 overlap `verify-fees.ts` and checks 12-14 overlap `verify-audit-logs.ts`, checks 9-11 cover `studyMaterialStorage.ts` and check 15 covers modal viewport CSS overflow constraints.
- **Dependencies:** `package.json:23`, `enrollmentFeeData.ts`, `studyMaterialStorage.ts`, `auditService.ts`, and `verify-fees.ts` / `verify-audit-logs.ts`.
- **Risk level:** Medium (dropping or merging carelessly could lose StudyMaterials & modal responsive checks).
- **Recommended action:** `KEEP` (reclassified from Phase 1 `MERGE`; review in Wave 4 only after checking coverage parity)
- **Reason for the decision:** Currently wired in `package.json`, passing `15/15`, and tests checks not fully covered elsewhere.

---

## Group D: Protected Academic Portal API Routes (3 Files)

### 17. `src/app/api/academic/homework/route.ts` (`70` lines, `2,974` B)
### 18. `src/app/api/academic/materials/route.ts` (`86` lines, `3,513` B)
### 19. `src/app/api/academic/materials/[id]/download/route.ts` (`50` lines, `2,150` B)
- **Current purpose:** Active Next.js API route handlers serving Teacher/Student/Parent homework submissions, study material CRUD, and signed/scoped file downloads.
- **Import/reference evidence:** Called by `ServerMaterialsView.tsx`, `src/lib/academic/read.ts`, and tested end-to-end by `scripts/attendance-integration/materials-cases.mjs`. All 3 plus `src/app/api/academic/route.ts` (`72`L) repeat `authIdentity()`, `handleFailure()`, and multipart `FormData` parsing boilerplate.
- **Runtime usage evidence:** Production routes for Academic Portal data and binary downloads.
- **Dependencies:** Protected Teacher, Student, Parent portals and `@/lib/academic/*`; note slight envelope nuance (`academic/route.ts` omits `error: known?.detail`, while `homework`/`materials`/`download` include `error: known?.detail`).
- **Risk level:** Medium-High (touches protected Academic Records & Portals + subtle error shape contract).
- **Recommended action:** `MERGE` (Protected - Requires Explicit Academic Wave Approval; share `apiHelper.ts` across all 4 academic routes while preserving `{ ok, reason, error }` envelopes)
- **Reason for the decision:** Duplicated boilerplate is real (~100 lines), but these routes sit in protected Teacher/Student/Parent academic APIs and require `npm run test:attendance-postgres` after any consolidation.

---

## Group E: False-Positive `MERGE` Candidates (`KEEP`) (3 Files)

### 20. `src/lib/auth/authGuard.ts` (`45` lines, `1,086` B)
- **Current purpose:** Exports `isValidAuthUser()` and `parseStoredAuthUser()` checking valid `AuthUser` objects and `UserRole` enum values.
- **Import/reference evidence:** `isValidAuthUser` is imported by client-safe `src/lib/auth/loadServerIdentity.ts:1`, client-only `src/lib/auth/demoAuthAdapter.ts:14`, AND `"server-only"` `src/lib/auth/profile.ts:5`!
- **Runtime usage evidence:** Shared isomorphic guard executed during server session hydration (`getCurrentIdentity`), client `/api/auth/me` parsing, and browser demo storage reads.
- **Dependencies:** Protected Authentication module (`profile.ts` imports `"server-only"`, `demoAuthAdapter.ts` is ~518 lines of client demo data).
- **Risk level:** High (Authentication protected area; improper merge either breaks `"server-only"` bundler boundaries or pulls 518 lines of demo fixtures into server/client auth).
- **Recommended action:** `KEEP` (false positive for Phase 1 `MERGE`; at most move `parseStoredAuthUser` into `demoAuthAdapter.ts` inside an approved Auth wave, leaving `isValidAuthUser` isolated)
- **Reason for the decision:** Already a minimal, cleanly scoped isomorphic guard preventing `"server-only"` vs client bundle cross-contamination.

### 21. `src/lib/cms/publicContent.ts` (`22` lines, `858` B)
- **Current purpose:** `server-only` facade exposing `getPublicCms()`, `getPublicPages()`, and `getPublicPage(slug)` switching cleanly between Postgres (`readPublishedCms`/`Pages`) and JSON snapshot fallback when `!isCmsDatabaseEnabled()`.
- **Import/reference evidence:** Imported by `8` App Router public routes (`layout.tsx`, `page.tsx`, `robots.ts`, `sitemap.ts`, `faq/page.tsx`, `privacy/page.tsx`, `terms/page.tsx`, `[slug]/page.tsx`).
- **Runtime usage evidence:** Invoked by every public SSR/ISR route.
- **Dependencies:** `mode.ts`, `pagesStore.ts`, `store.ts`, `sync/snapshot.ts`.
- **Risk level:** Medium (Protected CMS public data path).
- **Recommended action:** `KEEP` (false positive for forced merge)
- **Reason for the decision:** At 22 lines, `publicContent.ts` provides clean architectural separation so 8 public routes stay decoupled from `store.ts` / `pagesStore.ts` internals and protected CMS fallback rules.

### 22. `src/lib/cms/pagesMapper.ts` (`35` lines, `1,177` B)
- **Current purpose:** Pure row-mapping helpers (`rowToCmsPage`, `mergeWithSystemPageDefaults`) mapping PostgreSQL `cms_pages` rows to `CmsPageData`.
- **Import/reference evidence:** Imported by `pagesStore.ts:9`, `store.ts:8`, and protected `syncService.ts:9`.
- **Runtime usage evidence:** Active runtime mapper for CMS public pages and DB export.
- **Dependencies:** `cms_pages` schema, `defaults.ts`, `pagesStore.ts`, `store.ts`, `syncService.ts`.
- **Risk level:** Medium (Protected CMS sync dependency).
- **Recommended action:** `KEEP` (conditional `MERGE` into `pagesStore.ts` only if `syncService.ts` refactoring is later approved)
- **Reason for the decision:** Currently imported by `syncService.ts` (`src/lib/cms/sync/`) and `store.ts`, which do not belong in an unapproved cleanup wave.

---

## Group F: Content Baseline & CMS Defaults Consolidation (`INVESTIGATE`) (4 Files)

### 23. `src/content/hero.ts` (`16` lines, `481` B)
### 24. `src/content/landing.ts` (`311` lines, `12,546` B)
### 25. `src/content/site.ts` (`123` lines, `3,536` B)
### 26. `src/lib/cms/defaults.ts` (`455` lines, `17,111` B)
- **Current purpose:** Define structural baseline content (`heroBaselineContent`, `landingContent`, `siteSettings`) composed in `src/lib/cms/content.ts:1-4`, alongside granular fallback defaults (`DEFAULT_*`, `LEGACY_*`) in `defaults.ts`.
- **Import/reference evidence:** `hero.ts`, `landing.ts`, and `site.ts` are imported by `src/lib/cms/content.ts`; `defaults.ts` is imported by `27` routes/components/CMS editors (`layout.tsx`, `robots.ts`, `privacy`, `terms`, `Footer`, all landing sections, and CMS section tabs).
- **Runtime usage evidence:** Active runtime fallback hierarchy (`initialCmsContent` + per-component defaults when fields are absent in older CMS payloads).
- **Dependencies:** `src/lib/cms/content.ts`, `src/lib/cms/sync/sourceExport.ts` (imports `hero.ts`/`landing.ts`/`site.ts`?), and `27` consumers of `defaults.ts`. Moreover, Phase 1 noted content drift between `landing.ts` (`4` FAQs) and `defaults.ts` (`DEFAULT_FULL_FAQS` = 9 FAQs) plus `site.ts` (`"ArousH Academy"`) vs `defaults.ts` (`"Aroush Academy"`).
- **Risk level:** Medium-High (changing public content fallbacks or CMS hydration can alter public copy or legacy CMS hydration behavior).
- **Recommended action:** `INVESTIGATE` (reconcile business copy/hydration differences explicitly with owner approval before merging `content/*` and `defaults.ts`)
- **Reason for the decision:** Active baseline constants with known content/hydration drift that must not be merged silently without verifying public copy expectations and CMS fallback rules.
