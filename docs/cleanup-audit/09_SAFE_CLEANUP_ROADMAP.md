# 09 - Safe Phased Cleanup Roadmap (Pending Explicit User Approval)

**CRITICAL:** No files were modified during this Phase 1 audit. Every wave below MUST run only after explicit user approval, one wave per task, followed by full verification before starting the next wave. Do not run destructive DB commands (`db:push`, `drop`, or editing applied `drizzle/0000..0013_*.sql` migrations) on hosted production databases without backup verification.

---

## Wave 0 - Immediate Zero-Risk Hygiene (`P0`, Zero Behavior Change)

- **Scope:** Remove strictly unreferenced debris with `0` code/config callers.
- **Files to `REMOVE`:**
  1. `cms-integration-review.txt` (`662`L) and `cms-review.txt` (`1,789`L) - untracked root diff dumps.
  2. `src/components/dashboard/BatchesModule.tsx` (`342`L) - `0` imports.
  3. `src/lib/studyMaterialDownload.ts` (`75`L) - `0` imports in `src/` & `scripts/`.
  4. `public/images/classroom_hero.jpg` (`841,797` B) - `0` code callers.
  5. `src/styles/tokens.ts` (`151`L) - `0` code callers.
  6. All `6` files in `scratch/*.mjs` (`571`L) - orphaned Task 01/03/11 scripts.
  7. `qa-output/*.log` (`7` gitignored runtime logs) and `scripts/compare-dashboard-regression.mjs` (imports missing `sharp`).
- **Verification Gate:** `npx tsc --noEmit --incremental false`, `npm run lint`, `npm run test:content`, `npm run test:contrast`, plus domain tests.

---

## Wave 1 - Fix Confirmed Code Bugs and High-Risk Schema Drift (`P0` / `P1`)

- **Scope:** Fix actual correctness bugs and schema mismatches uncovered during the audit before refactoring modules:
  1. `EnquirySection.tsx:652,701` (`Student Full Name * *` double asterisk) & `:39` (`"Class IX-X"` initial fallback).
  2. `HeroGallery.tsx:266-267` (`preload` + `loading` `<Image>` conflict).
  3. `src/app/faq/page.tsx:101-132` (restore `.faq-item`, `.faq-chevron`, `.faq-answer`, `aria-hidden="true"`, and `--font-display`).
  4. `Button.tsx` & `Card.tsx` vs `globals.css` inline-style vs `:hover` specificity clash.
  5. **API `readJsonBounded` 503->400 & Missing `try/catch`:** `admin/account`, `admin/enquiries`, `cms/media`, `cms/pages`, `enquiries`, `admin/registrations` (`try/catch`, drop GET `origin`, add limit), `public/academics` (`try/catch`), and `/api/fees/qr` (targeted query instead of 10-query `readFees`).
  6. **Drizzle Snapshot & `CHECK` Alignment (`INVESTIGATE` first):** Add missing `7` `CHECK` constraints to `src/db/schema/cms.ts` and `src/db/schema/academic.ts`; repair missing `0010..0013` Drizzle snapshots safely so `npm run db:generate` stays non-destructive.
  7. **Resolve Governance Conflicts:** Update stale `docs/CONTEXT.md`, `README.md`, and reconcile `AGENTS.md:18` palette tokens with Limestone/Brick/Sage.
- **Verification Gate:** `typecheck`, `lint`, `npm run test:attendance-postgres` (disposable PG + Chromium), targeted API negative tests (`400` malformed JSON, QR deep-page lookup).

---

## Wave 2 - Simplify the CMS Pipeline While Preserving Offline Git-Clone Fallback (`P0` / `P1`)

- **Prerequisites:** Export latest Postgres published state cleanly into `src/generated/cms/published-content.json` and fix `hydrateCmsContent()` (`content.ts:201-203`) key-order-independent legacy footer check (`JSON.stringify` bug).
- **Execution Steps:**
  1. Update `src/content/index.ts` to read baseline modules or `published-content.json` directly (`resolveJsonModule: true`).
  2. Delete redundant `src/content/generated/*.ts` (`6` files, `1,274`L), `src/generated/cms/sync-manifest.json`, `src/lib/cms/sync/sourceExport.ts`, `startupSync.ts`, `src/instrumentation.ts`, `mediaSync.ts`, `syncService.ts`, `exportPublished.ts`, `sync/types.ts`, `src/app/api/cms/sync/route.ts`, and `CmsSyncPanel.tsx`.
  3. Shrink `src/lib/cms/sync/snapshot.ts` to a ~`45`L validated JSON fallback reader (`published-content.json`) and simplify `scripts/cms-sync.ts` into an explicit CLI (`npm run cms:export`) developers run before committing CMS updates.
  4. Consolidate `/developer` onto `/cms` (redirect `/developer` to `/cms`, fix `/developer/preview` non-home pathname support).
  5. Wrap `mediaStore.ts:updateMediaAssetMeta` in a DB transaction; remove redundant `syncPublishedFromDatabase` & `initialCmsContent` check in `pagesStore.ts:140,205-208`.
  6. Decide & execute retirement of `src/lib/cms/demoClient.ts`, `DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx` (retaining read-only snapshot fallback for non-DB mode).
  7. Clean `CmsWorkspace.tsx` (`useCmsWorkspace` hook), `CmsFooterManager.tsx` (drop dead action props & render-time validation), `CmsDashboardTab.tsx` (drop `pagesCount`), share `<CmsColorTokenGrid>` across `CmsDesignTab` & `CmsFooterDesignPanel`, and resolve `CmsPagesManager` unexposed nav/OG fields.
- **Verification Gate:** `typecheck`, `lint`, `npm run build` (test production build WITH and WITHOUT `DATABASE_URL` to verify fresh offline git-clone rendering!), run CMS Playwright verification (`save -> publish -> reload -> public page`).

---

## Wave 3 - Decouple Server vs Demo Portals and Decompose Monoliths (`P0` / `P1`)

- **Prerequisites:** Owner/product confirmation on:
  - Removing `ClassroomModule` / `Digital Student ID` tabs from `ServerDashboardShell` vs prioritizing DB/API implementation.
  - Fate of `POST /api/admin/developers` (`REMOVE` vs expose in `ServerAccount.tsx`).
  - Dropping `account_invitations` table + `invitation_activation_status` enum via additive forward migration `0014`.
- **Execution Steps:**
  1. Split `src/app/dashboard/page.tsx` -> `<ServerDashboardShell>` (server mode) vs dynamic `<DemoDashboardShell>`, removing `4,778`L demo coupling from production `/dashboard` bundle.
  2. Clean `ServerDashboardShell`: deduplicate `"Registrations"` / `"Registration Approvals"`, deduplicate/clarify `ServerSetup` vs directory tabs, hide unbuilt server tabs cleanly.
  3. Centralize `isServerAuthMode()` callers (`proxy.ts`, `LoginForm.tsx`, `RegisterForm.tsx`, `DashboardShell.tsx`, `AuthContext.tsx`), remove dead `guard.ts:requireRole`, prune dead `authTypes.ts` exports, split `AuthContext.tsx` demo callbacks from server state, and split `RegisterForm.tsx` into `ServerRegisterForm` & `DemoRegisterForm`.
  4. Decompose `DashboardShell.tsx` (shared `<StudentParentOverview>`, single responsive `<PortalNav>`), `DirectoryModule.tsx` (reuse shared views instead of 1,832L embedded copies + fix wrong attendance/mock-exam/date bugs), `Header.tsx` (`<NavMenuItem>` & `<AuthRoleMenu>`), and fix remaining demo bugs in `FeesModule`, `StudyMaterialsModule`, `AssessmentsModule`, `NoticesModule`, `AttendanceModule`, `AuditLogsModule`.
- **Verification Gate:** `npm run test:attendance-postgres`, `npm run test:attendance`, `npm run test:fees`, `npm run test:timetable`, `npm run test:examinations`, `npm run test:audit-logs`, `npm run test:cross-portal`, `typecheck`, `lint`, Playwright smoke test across all 4 server roles (`admin`, `teacher`, `student`, `parent`).

---

## Wave 4 - CSS, Script, Schema Alias, and Archive Hygiene (`P2` / `P3`)

1. Prune `globals.css` dead selectors, `22` unused variables, and duplicate reduced-motion blocks; extract `Header`/`CmsWorkspace`/`ServerDashboardShell` `<style jsx>` into CSS; retire `Pricing.tsx` (+ `PricingTier`) and confirm `FinalCta.tsx`/`Reviews.tsx`/`gsap` (`FooterIllustration.tsx`).
2. Share `academicApiHelper.ts` across all `4` `src/app/api/academic/**` routes and `recordServerAudit()` across `18` DB services; drop `18` unused schema camelCase aliases and evaluate redundant `idx_fee_payments_reference`.
3. Remove broken `verify-auth-profile-browser.mjs` & `db-test-phase-a.ts`; wire `verify-safety.mjs` / `verify-cms.ts` cleanly; consolidate `attendance-integration/` & `cms-sync` test harnesses and standardize TS runner (`tsx` vs `loader.mjs`); archive Oct 2026 audit notes and remove stale `docs/audit/` artifacts.
4. **Final Verification Gate:** Full `typecheck`, `lint` (`0` errors, target `0` warnings), `npm run build`, all `test:*` suites, and Postgres integration suite.
