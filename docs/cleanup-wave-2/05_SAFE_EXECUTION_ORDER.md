# 05 - Safe Recommended Execution Order (Post-Approval Only)

No changes have been applied in Phase 3. Any cleanup beyond Wave 0 + Wave 1 must wait for explicit user approval on each step below.

## Step 1 - Pre-Existing User Untracked Files (Only With Explicit User Confirmation)
- **Targets:** `cms-integration-review.txt`, `cms-review.txt`
- **Condition:** Only delete if the user explicitly confirms these two root review dumps are disposable.
- **Verification:** `git status --short` confirms no unintended deletions.

## Step 2 - Obsolete Historical Docs & Raw Audit Cleanup (Lowest Risk)
- **Targets:**
  1. Remove standalone obsolete notes (`0` code/script refs): `docs/audit/contrast-incomplete.md`, `docs/audit/dashboard-axe.md`, `docs/audit/RULES.md`, `docs/backend/implementation-progress.md`.
  2. Archive/merge the 7 Oct 26, 2026 logs (`docs/audit/phase-0-inventory.md` .. `phase-6-cross.md`) alongside `docs/audit/AUDIT_REPORT.md`, update `docs/audit/PROGRESS.md`, and remove `docs/audit/raw/axe-audit-results.json`.
- **Verification:** Link check on `docs/audit/PROGRESS.md` + `npm run typecheck` + `npm run lint`.

## Step 3 - Script & `package.json` Hygiene (Moderate Risk - Test Tooling Only)
- **Targets:**
  1. Remove `scripts/verify-auth-profile-browser.mjs` and remove `"test:auth-profiles:browser"` from `package.json:12` (note historical retirement in `docs/backend/profile-identity.md`).
  2. Remove `scripts/db-test-phase-a.ts` and remove `"db:test:phase-a"` from `package.json:33`.
  3. Wire `scripts/verify-safety.mjs` into `package.json` (`test:safety` or appended to `test:auth-profiles` using `node --import tsx`) and expand it with the `readJsonRecord` assertions verified in Wave 1.
  4. Resolve `scripts/cms-initial-content.ts` (`REMOVE` vs retain manual local DB seed).
  5. *(Optional, requires test-infra approval)* Extract shared Neon WebSocket driver & temp Next server helper across `scripts/cms-sync-driver.mjs` / `cms-sync-http.mjs` / `verify-cms-sync.mjs` and `scripts/attendance-integration/{configure-driver,http-server,server}.mjs`.
- **Verification:** Run `npm run test:auth-profiles`, `node --import tsx scripts/verify-safety.mjs`, `npm run typecheck`, `npm run lint`, and (when PG available) `npm run test:attendance-postgres` and `npm run test:cms-sync`.

## Step 4 - Safe Non-Portal UI & Route Consolidations (Low Risk)
- **Targets:**
  1. Extract shared `<SystemLegalPageView>` + metadata helper shared between `src/app/terms/page.tsx` and `src/app/privacy/page.tsx` (preserving both route URLs).
  2. Extract shared `<CmsColorTokenGrid>` into `src/components/cms/CmsPrimitives.tsx` reused by `CmsFooterDesignPanel.tsx` and `CmsDesignTab.tsx` (without altering CMS sync/persistence or breaking `scripts/verify-cms.ts`).
  3. *(Conditional on owner decision)* If retiring dormant SaaS Pricing banner is approved: remove `Pricing` case from `WebsiteSections.tsx`, remove `showPricing` UI toggle in `CmsFaqEnquiryEditor.tsx` & `CmsHomepageOverview.tsx`, handle `showPricing` safely in `hydrateCmsContent()`, and delete `src/components/landing/Pricing.tsx`.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm run test:content`, `npm run test:contrast`, `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts`, `npm run build`.

## Step 5 - Developer Route & Admin Provisioning Decisions (Protected Areas - Dedicated Auth/CMS Wave)
- **Prerequisites:** Explicit product decision on `/developer` vs `/cms` and `POST /api/admin/developers` (`REMOVE` vs expose in `ServerAccount.tsx`).
- **Order:**
  1. Update `src/app/dashboard/page.tsx:24`, `src/lib/auth/authTypes.ts:124`, and `src/lib/cms/store.ts:83` to target `/cms` cleanly (keeping redirect/headers on `/developer` if needed for bookmarks, or removing after verifying no stale links).
  2. Either wire `/api/admin/developers` in `ServerAccount.tsx` or delete `src/app/api/admin/developers/route.ts` together with `src/lib/cms/provision.ts`.
- **Verification:** `npm run test:auth-profiles`, `npm run test:attendance-api`, `npm run typecheck`, `npm run build`, and auth browser verification.

## Step 6 - Academic Route Helper Consolidation (Protected Academic Wave)
- **Targets:** Extract shared academic identity/error/FormData helper (`src/lib/academic/apiHelper.ts`) across `src/app/api/academic/route.ts`, `homework/route.ts`, `materials/route.ts`, and `materials/[id]/download/route.ts`, preserving exact HTTP status and `{ ok, reason, error }` envelopes.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm run build`, and full PostgreSQL integration tests (`scripts/attendance-integration/academic-cases.mjs`, `materials-cases.mjs`).

## Step 7 - CMS Sync Architecture Consolidation & Content Baseline Reconciliation (Highest Risk - Dedicated CMS Wave Only)
- **Prerequisites:** Explicit approval to modify the protected CMS synchronization architecture and/or retire Demo CMS (`demoClient.ts`). Never touch these piecemeal.
- **Order:**
  1. Fix `hydrateCmsContent()` (`content.ts:201-203`) key-order comparison bug and reconcile `defaults.ts` vs `landing.ts` / `site.ts` / `hero.ts` content drift.
  2. Only if runtime CMS sync removal is approved: refactor `src/content/index.ts` to read `published-content.json` / baselines directly, update `store.ts` / `pagesStore.ts` / `mediaStore.ts` / `CmsWorkspace.tsx` / `CmsDashboardTab.tsx` / `scripts/cms-sync.ts`, update `scripts/verify-cms-sync.mjs`, and remove `src/instrumentation.ts`, `src/lib/cms/sync/{exportPublished,mediaSync,sourceExport,startupSync,syncService,types}.ts`, `src/content/generated/*`, `sync-manifest.json`, `/api/cms/sync`, and `CmsSyncPanel.tsx` as one atomic batch.
  3. Only if Demo CMS retirement is approved: refactor `page.tsx`, `faq`, `privacy`, `terms`, `[slug]`, `PublicSiteFrame.tsx`, `CmsWorkspace.tsx`, `CmsAccountTab.tsx`, `enquiry.ts`, and `verify-cms.ts` before deleting `DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`, and `demoClient.ts`.
- **Verification:** `npm run cms:sync:verify`, `npm run test:content`, `npm run typecheck`, `npm run lint`, `npm run build` (both with DB offline and online), and full CMS E2E verification.
