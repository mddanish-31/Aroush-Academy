# Aroush Academy - Complete Cleanup Status Audit

Date: 2026-12-14
Branch: `main`
HEAD commit: `64a6963 refactor(cms): consolidate color token grid`
Audit type: Documentation-only consolidated status audit (zero source code edits, zero deletions, zero DB operations, zero Git staging/commits).

## 1. Sources Inspected and Cross-Check Basis

Inspected folders and files:

- `docs/cleanup-audit/`: `00_EXECUTIVE_SUMMARY.md` through `09_SAFE_CLEANUP_ROADMAP.md`, plus all 373 data rows of `10_FILE_ACTION_MATRIX.csv` (203 non-KEEP: 51 `REMOVE`, 26 `MERGE`, 108 `SIMPLIFY`, 18 `INVESTIGATE`; 170 `KEEP`).
- `docs/cleanup-execution/`: `DELETED-FILES.md`, `PRESERVED-FILES.md`, `REMAINING-APPROVAL-REQUIRED.md`, `VERIFICATION-RESULTS.md`, `WAVE-0-EXECUTION.md`, `WAVE-1-BUG-FIXES.md`.
- `docs/cleanup-wave-2/`: `01_REMOVE_VERIFICATION.md` through `07_EXECUTIVE_SUMMARY.md`.
- `docs/cleanup-wave-2A/`: `01_EXECUTION_SUMMARY.md` through `06_DEFERRED_ITEMS.md`.
- `docs/cleanup-wave-2B/`: `01_TERMS_PRIVACY_AUDIT.md` through `06_EXECUTIVE_SUMMARY.md`.
- `docs/cleanup-wave-2B-execution/`: `01_IMPLEMENTATION_SUMMARY.md` through `04_TEST_RESULTS.md`.
- `docs/full-regression-audit/`: `01_EXECUTIVE_SUMMARY.md` through `13_PRIORITIZED_REMEDIATION_ROADMAP.md`.
- Root files: `cms-integration-review.txt` (661 lines), `cms-review.txt` (1,788 lines), `AGENTS.md`, `package.json`, `docs/CONTEXT.md`.
- Live read-only cross-checks run in this session: `git log -n 4 --oneline`, `git show --stat --summary` for `02b2dc4`, `2739b3a`, and `64a6963`, `git status --short`, `git diff --name-only`, `git diff --staged --stat`, `Test-Path` across 24 deleted items and 20 retained items, `drizzle/meta/` vs `drizzle/*.sql` listing, and targeted `Select-String` checks on `CmsPrimitives.tsx`, `CmsDesignTab.tsx`, `CmsFooterDesignPanel.tsx`, `src/lib/cms/store.ts`, `src/lib/academy/setup.ts`, `src/lib/academic/downloadToken.ts`, `src/lib/auth/guard.ts`, and `src/app/api/admin/registrations/route.ts`.

Note: `docs/cleanup-wave-2A/` and `docs/cleanup-wave-2B-execution/` were not listed in the prompt but were found in `docs/` and read in full as essential execution evidence.

## 2. Executive Status Matrix

| Stream | Claimed In Reports | Live Repo Evidence | Actual Status |
|---|---|---|---|
| Cleanup Wave 0 (18 deletions + `scratch/`) | Completed (`docs/cleanup-execution/`) | Commit `02b2dc4` deletes 11 tracked files; `Test-Path` is `False` for all 18 files and `scratch/`; `qa-output/` is empty | Completed and committed (verified on disk and in Git) |
| Cleanup Wave 1 (6 bugs across 13 `src/` files) | Completed (`WAVE-1-BUG-FIXES.md`) | Commit `02b2dc4` modifies all 13 files; browser/live-DB checks were not recorded in that report | Code fixes completed and committed; UI/live HTTP verification incomplete |
| Cleanup Wave 2A (5 deletions + `package.json` scripts + 3 doc updates) | Completed (`docs/cleanup-wave-2A/`) | Commit `2739b3a` deletes all 5 files, removes `test:auth-profiles:browser` and `db:test:phase-a`, adds `test:safety`, updates 3 `docs/backend/*.md`; `Test-Path` is `False` for all 5 | Completed and committed (verified on disk, in `package.json`, and in Git) |
| Cleanup Wave 2B Candidate B (`CmsColorTokenGrid`) | Completed (`docs/cleanup-wave-2B-execution/`) | Commit `64a6963` defines `CmsColorTokenGrid` at `CmsPrimitives.tsx:466` and consumes it in `CmsDesignTab.tsx:11,300` and `CmsFooterDesignPanel.tsx:8,57` | Code refactor completed and committed; interactive DOM/browser test not run |
| Cleanup Wave 2B Candidate A (`terms` / `privacy` wrapper) | Recommended `KEEP` / deferred | Both 40-line `page.tsx` files remain untouched | Intentionally deferred (`KEEP`) |
| Cleanup Wave 2 remaining `REMOVE` docs (2) & `phase-0..6` merge (7) | Pending approval | `dashboard-axe.md`, `raw/axe-audit-results.json`, `phase-0..6` still exist on disk | Pending |
| Cleanup Wave 2 test harness merges & `cms-initial-content.ts` | Pending approval | Untouched; `scripts/cms-initial-content.ts` still exists | Pending |
| Cleanup Wave 2 CMS sync / Demo CMS / `/developer` / `Pricing.tsx` | Pending approval / protected | All 16 sync/generated files, 3 Demo CMS files, `src/app/developer/page.tsx`, `Pricing.tsx`, `api/admin/developers/route.ts`, `lib/cms/provision.ts` still exist | Blocked / deferred pending architecture decision |
| Cleanup Waves 3 & 4 (portal splits, monoliths, dead exports, CSS, `gsap`, DB aliases) | Planned in `09_SAFE_CLEANUP_ROADMAP.md` | Not executed; `DashboardShell.tsx`, `DirectoryModule.tsx`, `guard.ts:requireRole`, etc. remain | Pending |
| Security Wave 1A (uncommitted working tree) | Audited and tested locally with mocks | 35 tracked files modified + untracked `scripts/verify-wave1a-security.mjs`; nothing staged or committed | Partially completed (implemented and mock-tested locally; uncommitted; live Postgres untested) |
| Security Wave 1B & remaining regression findings | Identified in `docs/full-regression-audit/` | `setup.ts:127` still only flips `teachers.status`; `downloadToken.ts:9,13` still uses `globalThis` fallback; `drizzle/meta/` stops at `0009_snapshot.json` while SQL runs to `0013` | Pending |

## 3. Completed Work

### 3.1 Committed and Verified Against Git / Disk

- **Wave 0 deletions (Commit `02b2dc4`, 18 files + empty `scratch/`):**
  - Tracked (11): `public/images/classroom_hero.jpg`, `src/styles/tokens.ts`, `src/components/dashboard/BatchesModule.tsx`, `src/lib/studyMaterialDownload.ts`, `scratch/verify_demo_storage.mjs`, `scratch/verify_downloads.mjs`, `scratch/verify_full_website.mjs`, `scratch/verify_module_render.mjs`, `scratch/verify_production_homepage.mjs`, `scratch/verify_roadmap_consistency.mjs`, `scripts/compare-dashboard-regression.mjs`.
  - Gitignored logs (7): `qa-output/attendance-postgres-server.log`, `qa-output/cms-sync-server-1.log`, `qa-output/cms-sync-server-2-restart.log`, `qa-output/cms-sync-server-3-offline.log`, `qa-output/cms-sync-server-3b-unreachable.log`, `qa-output/cms-sync-server-4-fail-export.log`, `qa-output/cms-sync-server-5-retry.log`.
  - Evidence: `git show --stat --summary 02b2dc4` and `Test-Path` (`False` for all 18 files and `scratch/`). `qa-output/` directory is empty.
- **Wave 1 bug fixes (Commit `02b2dc4`, 13 `src/` files):**
  - `EnquirySection.tsx`: `requiredLabel()` preventing malformed `* *` labels.
  - `HeroGallery.tsx`: removed Next.js 16 `<Image>` `preload` + `loading` conflict.
  - `src/app/faq/page.tsx`: restored `.faq-item`, `.faq-chevron`, `.faq-answer`, and `aria-hidden="true"`.
  - `src/components/ui/Button.tsx` and `Card.tsx`: removed inline color/border styles overriding `globals.css` `:hover` rules.
  - `src/lib/auth/requestSafety.ts` + 5 API routes (`admin/account`, `admin/enquiries`, `cms/media`, `cms/pages`, `enquiries`): added `readJsonRecord()` mapping invalid JSON to HTTP `400` instead of `503`.
  - `src/lib/finance/ledger.ts` + `src/app/api/fees/qr/route.ts`: replaced full `readFees()` pipeline with targeted `readFeeQrTarget()` plus `financeFailure()`.
  - Caveat: Wave 1 verification relied on static/unit/build checks; live browser visual and live DB verification were not recorded in `VERIFICATION-RESULTS.md`.
- **Wave 2A safe cleanup (Commit `2739b3a`):**
  - Deleted 5 files: `docs/audit/contrast-incomplete.md`, `docs/audit/RULES.md`, `docs/backend/implementation-progress.md`, `scripts/verify-auth-profile-browser.mjs`, `scripts/db-test-phase-a.ts`.
  - Updated `package.json`: removed `test:auth-profiles:browser` and `db:test:phase-a`; registered `test:safety` (`node --import tsx scripts/verify-safety.mjs`). Verified directly in current `package.json:12`.
  - Updated historical notes in `docs/backend/academy-setup.md`, `docs/backend/account-access.md`, and `docs/backend/profile-identity.md`.
  - Evidence: `git show --stat --summary 2739b3a`, `Test-Path` (`False` for all 5), and live `package.json`.
- **Wave 2B Candidate B consolidation (Commit `64a6963`):**
  - Extracted shared `CmsColorTokenGrid` into `src/components/cms/CmsPrimitives.tsx:466` and replaced duplicated color-token + hex validation + WCAG AA grids in `src/components/cms/sections/CmsDesignTab.tsx:11,300` and `src/components/cms/sections/CmsFooterDesignPanel.tsx:8,57`.
  - Net diff in `64a6963`: `src/components/cms/` changed `+127/-136` (net `-9` lines, plus 4 execution report files).
  - Caveat: `verify-cms.ts` checks text/hygiene rules on disk; interactive browser/DOM testing of `CmsColorTokenGrid` was not executed.

### 3.2 Completed Locally in Working Tree Only (Uncommitted)

These changes are NOT in commit `64a6963`. They live as unstaged changes across 35 tracked files plus untracked `scripts/verify-wave1a-security.mjs`:

- Security hardening Wave 1A (`SEC-01`, `SEC-02`, `SEC-03`, `SEC-06`, `SEC-09`, `SEC-10`, `SEC-12`, `ADM-09`, `SEC-14` partial for `payee:%`):
  - Removed global `redeem:global` lockout; added advisory-locked `limitCredentialAttempts`, non-locking token pre-check before scrypt, and `FOR UPDATE` re-verification in `changePassword()`.
  - Added trusted-proxy `getClientIp()` (replacing direct `x-forwarded-for` reads across all 7 routes).
  - Added streaming-bounded `readFormDataBounded()` on `academic/materials`, `academic/homework`, and `cms/media` (and excluded `api/` in `src/proxy.ts`).
  - Separated `PayloadTooLargeError` (`413`) from `SyntaxError`/`TypeError` (`400`/`401`) across JSON routes; added `requireEmail` non-string guard in `enquiries/route.ts`; hardened JSON array rejection, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer` on token routes, and `try/catch` `503` handlers (`admin/registrations`, `approve`, `public/academics`).
  - Added advisory-locked concurrency safety in `login.ts` (including `payee:%` exclusion and stale same-IP failure cleanup), `register.ts` (explicit unknown-IP policy, duplicate/cross-role races, UUID checks), and `enquiries/route.ts` (8/15m, 60s dedupe, hashed unknown-IP key).
  - Tightened RFC UUID validation in `recovery/route.ts`, `enquiriesStore.ts`, and `mediaStore.ts`.
  - Expanded `scripts/verify-safety.mjs` and created `scripts/verify-wave1a-security.mjs` (14 passing check groups, mocked `AsyncLocalStorage` transactions only).
- Note: These uncommitted edits passed `typecheck`, `lint` (0 errors, 6 pre-existing warnings), `test:safety`, `test:auth-profiles`, `verify-wave1a-security.mjs`, `npm run build` (46/46 routes, unsandboxed), and `git diff --check` in the prior turn of this session, but **have not been verified against live PostgreSQL or committed**.

## 4. Partially Completed Work

1. **Wave 1 API error hygiene:** `admin/registrations/route.ts` got `try/catch` and `no-store` in the uncommitted Wave 1A working tree, and `public/academics/route.ts` got `try/catch`, **but** `admin/registrations/route.ts` still has no `.limit()` pagination (verified via `Select-String`) and still retains its redundant GET `origin` check.
2. **Wave 1 `EnquirySection.tsx`:** Double asterisk (`* *`) fixed in `02b2dc4`, but `"Class IX-X"` initial fallback mismatch and verbose inline styles remain unaddressed in cleanup tracking.
3. **Wave 1 `src/app/faq/page.tsx`:** Missing accordion CSS classes fixed in `02b2dc4`; font token `--font-display` vs `--font-fraunces` note from `05_PUBLIC_WEBSITE_AND_DESIGN_AUDIT.md` remains unverified/open.
4. **Wave 1A `SEC-14` (`login.ts` IP exclusions):** `payee:%` was added to `notLike` exclusions in the uncommitted working tree, while `enquiry:%` was not added to `notLike` (currently inserts `success: true`, so it does not trigger `success = false` counts, though future failures would unless explicitly excluded).
5. **Strict RFC UUID cleanup:** Fixed in uncommitted `recovery/route.ts`, `enquiriesStore.ts`, and `mediaStore.ts`, **but** `src/lib/cms/store.ts:223` still uses loose `/^[0-9a-f-]{36}$/i` (verified live) and `src/lib/academic/fileStorage.ts:83` uses `/[0-9a-f-]{36}/i`.
6. **Cleanup Audit Wave 2 `REMOVE` group (33 remaining after Wave 0):** Only 5 of the 7 approved/safe docs & broken scripts were removed in Wave 2A; `docs/audit/dashboard-axe.md` and `docs/audit/raw/axe-audit-results.json` remain on disk (alongside the 7 `phase-0..6` logs and 24 protected/reclassified items).
7. **Database/CMS documentation hygiene:** Wave 2A updated 3 `docs/backend/*.md` files and deleted `implementation-progress.md`, **but** `docs/CONTEXT.md` (still dated 2026-10-26, claiming no DB/API), `README.md`, `AGENTS.md` (palette `#2F4156`/`#567B8D` vs `globals.css` Limestone/Brick/Sage), and `docs/backend/schema-plan.md` remain stale.
8. **Wave 1A commit status:** Implemented and mock-tested locally, but still uncommitted across 35 tracked files + 1 untracked script.

## 5. Pending Work

### 5.1 Security Hardening Pending (Separate from General Cleanup)

- **High severity (`docs/full-regression-audit/`):**
  - `SEC-04` / `ADM-01` / `TCH-01`: `src/lib/academy/setup.ts:127` (verified live) deactivates only `teachers.status`, leaving `users.status = "active"`, active `sessions`, and teacher write checks (`posts.ts`, `materials.ts`, `read.ts`, `markAttendance.ts`) unblocked.
  - `SEC-05` / `ADM-02` / `ADM-03`: `src/lib/academy/setup.ts:142-156` silently reactivates inactive students on class/board edits and does not suspend `users`, revoke sessions, or pause enrollments on deactivation.
  - `DB-01`: `drizzle/meta/` snapshots stop at `0009_snapshot.json` while migrations run through `0013_academic_materials_and_homework.sql` (verified live), and 7 SQL `CHECK` constraints (`cms.ts` 5, `academic.ts` 2) are missing from the Drizzle TS schema.
- **Medium severity:**
  - `SEC-07` / `STU-01`: `src/lib/academic/downloadToken.ts:9,13` (verified live) still falls back to a random per-process `globalThis` secret when `FILE_SIGNING_SECRET` is missing or under 16 chars.
  - `SEC-08` / `TCH-03`: `src/lib/academic/materials.ts:525,538` author check bypasses batch reassignment and exposes another author's draft via token.
  - `SEC-11`: `src/app/api/academic/materials/[id]/download/route.ts:28` allows `?disposition=inline` on student submissions.
- **Low / hygiene:**
  - `SEC-13`: `src/app/api/admin/developers/route.ts` lacks `Referrer-Policy: no-referrer` on token responses (also orphaned with zero UI callers).
  - `SEC-15`: No purge job/routine for expired `sessions` (`idx_sessions_expires_at`), old `login_attempts`, or used `password_reset_tokens`.
  - `SEC-17`: `src/lib/finance/payee.ts:25` returns `409` instead of `429` with `Retry-After` on rate limits and counts valid attempts.
  - `SEC-18` (Demo mode only): client-side `correctOptionIndex` in `src/types/index.ts:630` and `students[0]` fallback in `FeesModule.tsx`.
  - `src/lib/cms/store.ts:223` loose UUID regex; `src/app/activate/page.tsx` client root blocks `robots: noindex` metadata.

### 5.2 Functional Bugs and Integration Gaps (`docs/full-regression-audit/`)

- **High severity:**
  - `CMS-01`: `src/lib/cms/sync/syncService.ts` `getCmsSyncReport(true)` loads and discards up to 200 media blobs into memory.
- **Medium severity:**
  - `STU-02`: homework resubmission does not clear stale `feedback`, `reviewed_by_id`, `reviewed_at`.
  - `TCH-02`: `read.ts:130` remarks query returns empty without `studentId`, hiding teacher-authored remarks.
  - `GAP-01`: `read.ts:79` misattributes admin-created batch notices to the batch teacher.
  - `GAP-02`: `ledger.ts:106` skips `enrollments.status === "active"` when creating fee obligations.
  - `PAR-02`: pending UPI submissions ignored in balance check, allowing overlapping proofs exceeding dues.
  - `CMS-02`: `content.ts:201-202` key-order-sensitive `JSON.stringify` comparison fails against Postgres `jsonb`, keeping legacy 2-column footer presets.
  - `CMS-03`: `pagesStore.ts:207-208` calls `syncPublishedFromDatabase` on both draft and published branches; lacks `FOR UPDATE`/version lock; `PATCH` upserts by slug; `DELETE` returns `400` instead of `404`.
  - `CMS-04`: `src/app/cms/page.tsx` and `src/app/developer/page.tsx` turn transient `getCurrentUser()` DB errors into `/login` redirects.
  - `CMS-05`: `mediaStore.ts` `updateMediaAssetMeta` lacks DB transaction (also refetches/decodes full `data_base64` on metadata update); `deleteMediaAsset` skips reference check.
  - Additional findings surfaced in `cms-review.txt` (raw diff of commit `c7fa863`): `pagesStore.ts` passes static `initialCmsContent` into `verifyDatabaseMediaReferences`; `mediaStore.ts:getMediaAssetBinary` writes to disk on `GET` and falls back to local disk even when DB returns no row (deleted asset risk); empty `catch {}` around local FS sync ops.
  - `ADM-04` / `PAR-05`: duplicate Admin tabs (`Registrations` vs `Registration Approvals`, `Directory` vs `Setup`) and placeholder `"unavailable in server mode"` tabs (`Online Classroom`, `Digital Student ID`).
  - `ADM-05`, `ADM-06` / `TCH-07`, `PAR-01`, `GAP-03`: missing server-mode CRUD (admin assessment authoring/attendance correction, notice edit/delete, draft assessment delete, parent-student unlink/re-link API, notifications, printable fee receipt, academic/fee CSV export, fee proof upload, certificates, online MCQ exams).
- **Low severity:** `ADM-08`, `ADM-10`, `STU-03`, `STU-04`, `STU-05`, `STU-07` / `PAR-06`, `TCH-04`, `TCH-05` (`window.prompt`), `TCH-06` (`onBlur` marks save), `CMS-07` (`robots.ts` / `activate/page.tsx`), `CMS-08` (`page.tsx` `await connection()`), `CMS-09` (`ArousH` casing, `aroushh_` cookie typo, palette/pill drift), `CMS-11` (boot-time FS writes on serverless `EROFS`), `Reveal.tsx` SSR `opacity:0` flash + listener leak, missing `error.tsx` boundary, timezone shift in `ServerAcademic.tsx:152`.

### 5.3 General Code Cleanup and Technical Debt (`docs/cleanup-audit/`, `cleanup-wave-2/`)

- **Low-risk docs & scripts:**
  - `docs/audit/dashboard-axe.md` (0 refs) and `docs/audit/raw/axe-audit-results.json` (cited only by `phase-6-cross.md:10`).
  - Archive/merge 7 historical logs (`docs/audit/phase-0-inventory.md` through `phase-6-cross.md`, 1,099 lines) and update `docs/audit/PROGRESS.md`.
  - Wire `scripts/verify-cms.ts` (391 lines, 153 assertions) and decide on `scripts/verify-backup-restore.mjs` (24 lines) in `package.json`.
  - Consolidate duplicate test harnesses (`scripts/cms-sync-driver.mjs` + `scripts/attendance-integration/configure-driver.mjs`, `cms-sync-http.mjs` + `http-server.mjs`, `attendance-integration/server.mjs` + `verify-cms-sync.mjs`) and standardize `scripts/loader.mjs` (11 scripts) vs `tsx` (15 uses).
  - Review overlap among `db-test-admissions.ts`, `db-test-auth.ts`, `dev-test-server.mjs`, `test-auth-http.mjs`, `verify-browser-qa-flows.ts`, and slim stale `scripts/qa-browser.mjs` (1,710 lines).
- **Code, bundle, CSS, and schema hygiene (Waves 3-4):**
  - Split server vs demo dashboard bundles (`src/app/dashboard/page.tsx`, `ServerDashboardShell.tsx` vs 4,778-line `DashboardShell.tsx`); decompose `DirectoryModule.tsx` (5,994 lines), `AssessmentsModule.tsx` (3,696), `FeesModule.tsx` (3,160), `StudyMaterialsModule.tsx` (2,750), `TimetableModule.tsx` (2,103), `IdCardManagementModule.tsx` (2,023), `ClassroomModule.tsx` (1,820), `RegisterForm.tsx` (1,268), `Header.tsx` (1,201), `CmsWorkspace.tsx` (1,316), `CmsFooterManager.tsx` (1,026).
  - Centralize inline `isServerAuthMode()` checks across 5 files (`proxy.ts`, `LoginForm`, `RegisterForm`, `DashboardShell`, `AuthContext`); split `AuthContext.tsx`.
  - Extract shared `academicApiHelper.ts` across 4 `src/app/api/academic/**` routes and `recordServerAudit()` across 18 DB service files.
  - Prune dead exports: `src/lib/auth/guard.ts:requireRole` (confirmed still present live), 4 dead `authTypes.ts` exports, 2 dead `academic/access.ts` exports, `finance/rules.ts:academyToday`, 8 dead `attendanceCalculations.ts` exports, 2 dead `classroomData.ts` exports, `content/types.ts:BuiltInSectionId`, 9-11 unused `src/types/index.ts` types, 18 unused Drizzle camelCase schema aliases, unused `account_invitations` table + `invitation_activation_status` enum (via forward migration only), and 9 unused optional DB columns.
  - Prune `src/app/globals.css` (1,616 lines: 8 dead selectors, 22 unused vars, duplicate reduced-motion blocks, `<style jsx>` extraction); fix 6 pre-existing `@next/next/no-img-element` warnings (all in Demo-only `DigitalIdCard.tsx`, `FeesModule.tsx`, `IdCardManagementModule.tsx`).
  - Evaluate single-consumer dependencies: `gsap` (`FooterIllustration.tsx:4`, replaceable with CSS keyframes) and `@axe-core/playwright` (`scripts/qa-browser.mjs:2`). Note: `react-dom` is a required Next/React peer dependency (false positive).
  - Governance drift: reconcile `AGENTS.md` palette/font rules (`#2F4156`/`#567B8D` vs `globals.css` Limestone/Brick/Sage and `Besley`), pill button/badge styling vs `AGENTS.md`, and stale `docs/CONTEXT.md` + `README.md`.
- **Untracked diff dumps in repo root (`cms-integration-review.txt`, `cms-review.txt`):**
  - Confirmed pure raw `git diff` dumps of already-committed `c7fa863` (5 + 13 = 18 files, zero prose/comments). Their substantive issues are tracked above. Safe to remove **only** after explicit user approval (currently preserved as user-created untracked files).

## 6. Blocked / Deferred Work (Requires Explicit Approval or Decisions)

- **Protected CMS Sync & Generated Source Architecture (16 files):** `src/instrumentation.ts`, `src/lib/cms/sync/{exportPublished,mediaSync,sourceExport,startupSync,syncService,types}.ts`, `src/content/generated/{index,publishedHero,publishedLanding,publishedLegal,publishedMedia,publishedSite}.ts`, `src/generated/cms/sync-manifest.json`, `src/app/api/cms/sync/route.ts`, `src/components/cms/sections/CmsSyncPanel.tsx`. Explicitly frozen across Waves 0/1, 2A, 2B, and 1A. Needs owner decision: simplify to CLI-only JSON export (`published-content.json`) vs retain runtime sync.
- **Protected Demo CMS (3 files):** `DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`, `src/lib/cms/demoClient.ts` (actively used when `!isServerAuthMode()`).
- **`/developer` Route Consolidation & Orphaned Provisioning Endpoint:** `src/app/developer/page.tsx` (13 refs; merge onto `/cms`, do not delete standalone) and `POST /api/admin/developers` + `src/lib/cms/provision.ts` (decide: expose UI in `ServerAccount.tsx` vs decommission).
- **Dormant Landing Modules & Content Baseline Drift:** `Pricing.tsx` (wired behind `showPricing: false` in `WebsiteSections.tsx`), `FinalCta.tsx`, `Reviews.tsx`, `scripts/cms-initial-content.ts`, and `defaults.ts` vs `src/content/{hero,landing,site}.ts` drift (4 vs 9 FAQs, `"ArousH"` vs `"Aroush"`).
- **Terms & Privacy Legal Wrapper (`src/app/terms/page.tsx`, `src/app/privacy/page.tsx`):** Reclassified from `MERGE` (Wave 2) to `KEEP` / deferred (Wave 2B) because extracting `SystemLegalPage.tsx` saves only ~10 net lines and risks Next 16 metadata/`<Suspense>` regressions.
- **Pre-existing User Untracked Files:** `cms-integration-review.txt`, `cms-review.txt` (plus prior audit folders).
- **Drizzle Forward Migrations (`account_invitations`, 7 `CHECK` constraints, missing `0010..0013` snapshots):** Blocked until deliberate schema/migration window with verified DB backup.
- **Product Decisions for Server Portals:** Keep/build vs hide `Online Classroom` and `Digital Student ID` server tabs; decide server-mode parity scope for exams, certificates, notifications, fee proofs, receipts, and parent-child link management.

## 7. Items Requiring Fresh Verification

1. **Live PostgreSQL concurrency & transaction tests:** Wave 1A mocked tests (`AsyncLocalStorage`) do **not** validate real Neon/PostgreSQL `pg_advisory_xact_lock`, connection-pooler behavior, `FOR UPDATE` row locking, or lock timeouts for login, registration, enquiries, `changePassword`, and recovery redemption.
2. **Wave 1A staging/proxy checks:** Validate `TRUSTED_PROXY_HOPS` behind the actual reverse proxy/CDN and confirm platform multipart body caps match `readFormDataBounded` (`~15.25 MB` academic, `~2.13 MB` CMS media).
3. **Live DB CMS sync & publish E2E:** All three cleanup waves (`0/1`, `2A`, `2B`) recorded `npm run cms:sync:verify` in **offline** `snapshot_fallback` mode (`dbAvailable: false`, timeout). Live publish -> DB -> source snapshot -> public page flow remains unverified in recent cleanup runs.
4. **External media network check:** `npm run test:media` failed in Wave 0/1 (exit 1, offline sandbox `fetch failed` on Unsplash URLs) and was skipped in Waves 2A/2B.
5. **Real browser / interactive UI / accessibility checks:**
   - Wave 1 UI fixes (`EnquirySection`, `HeroGallery`, `/faq` accordion, `Button`/`Card` `:hover`).
   - Wave 2B `CmsColorTokenGrid` interactive behavior (color picker, invalid hex `role="alert"`, `aria-invalid`, narrow-viewport overflow, reset buttons).
   - Server-mode Playwright + axe-core audit (`ServerDashboardShell` and `Server*` modules at 390px and 1440px). Historical `qa:browser` only tested Demo mode (96 axe violations from 2026-10-27).
6. **API handler coverage gap:** 33 of 34 API routes lacked handler tests in `docs/full-regression-audit/11_TEST_COVERAGE_AND_VERIFICATION.md` (Wave 1A mock script now exercises 18+ JSON/multipart routes for boundary/auth/rate-limit rules, but still lacks full CRUD handler tests for academic, finance, setup, and CMS lifecycle flows).
7. **Database/backup scripts not run in cleanup waves:** `db:ping`, `db:migrate:test`, `db:test:auth`, `db:test:admissions`, `test:attendance-postgres`, `test:cms-sync`, `test:auth-http`, `scripts/verify-backup-restore.mjs`.
8. **Wave 1/2A/2B report omissions:** `VERIFICATION-RESULTS.md` omitted raw output for `test:fees`, `test:browser-qa`, `verify-cms.ts`, `test:media`, and diff hygiene; Wave 2A/2B each failed 3x in Windows sandbox builds (`EPERM: mkdir`) before passing unsandboxed.

## 8. Cross-Wave Duplicate / Overlapping Items & Discrepancies

- **No double-deletions or conflicting edits:** Wave 0 (`18` deletions), Wave 1 (`13` `src/` edits), Wave 2A (`5` deletions + `package.json` + `3` docs), and Wave 2B (`3` CMS UI edits) handed off sequentially with zero overlapping file modifications.
- **Repeated deferred inventories:** `cms-integration-review.txt`, `cms-review.txt`, CMS sync (16 files), `/developer`, `api/admin/developers` + `provision.ts`, `Pricing.tsx`, `cms-initial-content.ts`, duplicate test harnesses, portal monoliths, Drizzle `0010..0013` drift, `globals.css`, and `gsap` are duplicated across `PRESERVED-FILES.md`, `REMAINING-APPROVAL-REQUIRED.md`, `06_DEFERRED_ITEMS.md`, and Wave 2B exclusions.
- **Verdict change (Wave 2 vs Wave 2B):** `terms/page.tsx` and `privacy/page.tsx` moved from `MERGE` in `docs/cleanup-wave-2/` to `KEEP` / defer in `docs/cleanup-wave-2B/`.
- **Discrepancy on `scripts/verify-safety.mjs`:** Listed as unwired in `docs/cleanup-wave-2/` (0 `package.json` refs), then referenced as `npm run test:safety` in `docs/cleanup-wave-2B/`, and verified as actually registered in `package.json:12` (added in Wave 2A commit `2739b3a`).
- **Stale cross-wave bug list overlap:** `docs/cleanup-audit/10_FILE_ACTION_MATRIX.csv` still marks Wave 1 fixed bugs (`EnquirySection`, `HeroGallery`, `faq/page.tsx`, `Button`, `Card`, `fees/qr`, 5 `readJsonRecord` routes) and Wave 2B (`CmsFooterDesignPanel`, `CmsDesignTab`) as pending `SIMPLIFY`/`MERGE` because Phase 1 CSV is an immutable baseline snapshot.
- **Minor internal discrepancies across historical docs:**
  - Palette hex disagreement inside `docs/cleanup-audit/` (`#F6F2EA`/`#A0523D`/`#8E9382`/`#2C241E` vs `#823F2D`/`#3E4337`) and vs `AGENTS.md` (`#2F4156`/`#567B8D`).
  - `cms-integration-review.txt` line count listed as `662` vs `661` (trailing newline).
  - `07_DEPENDENCY_AND_SCRIPT_AUDIT.md:50` says 33 healthy scripts (lists 32); `06_BACKEND_DATABASE_AND_API_AUDIT.md:32` says 18 `KEEP` routes (lists 17 + `approve` which CSV marks `SIMPLIFY`).
  - Wave numbering collision: `docs/cleanup-audit/` "Wave 1" = UI/API bug fixes (committed `02b2dc4`), while `docs/full-regression-audit/` "Wave 1" / "Wave 1A" = security hardening (currently uncommitted).
  - `docs/cleanup-wave-2A/02_FILES_REMOVED_OR_PRESERVED.md:33` notes prompt filenames `phase-1-duplicates.md..phase-5-quality.md` vs actual `phase-0-inventory.md..phase-6-cross.md`.

## 9. Recommended Execution Order

1. **Review & commit Wave 1A security hardening (after live Postgres test):** Run real PostgreSQL concurrency tests for `login`, `register`, `enquiries`, `changePassword`, and `redeemCredential`, verify `TRUSTED_PROXY_HOPS` and edge body caps in staging, then commit the 35 modified files + `scripts/verify-wave1a-security.mjs`.
2. **Security Wave 1B (High/Medium security blockers):** Fix `SEC-04`/`SEC-05` (`setup.ts` teacher/student deactivation and reactivation bug + active teacher checks), `SEC-07` (`downloadToken.ts` fail-closed `FILE_SIGNING_SECRET`), `SEC-08`/`SEC-11` (material draft/reassigned-author download auth + force `attachment` for submissions), `store.ts:223` strict UUID regex, and `SEC-17` (`payee.ts` `429`).
3. **Database snapshot safety (`DB-01`):** With a verified DB backup and non-destructive check, sync missing Drizzle `CHECK` constraints (`cms.ts`, `academic.ts`) and repair `0010..0013` snapshots so `db:generate` is trustworthy again.
4. **Cross-portal & CMS correctness (Regression Wave 2):** Fix `CMS-01` (metadata-only `getCmsSyncReport`), `CMS-02` (key-order-independent footer preset check), `CMS-03` (`pagesStore` draft sync + lock + `initialCmsContent` fix + `404`), `CMS-04` (`cms`/`developer` DB error handling), `CMS-05` (`mediaStore` transaction, ref check, delete-fallback & GET-write bug), plus `STU-02`, `TCH-02`, `GAP-01`, `GAP-02`, `PAR-02`, `ADM-08`, `ADM-10`, `TCH-04`, `STU-03`/`04`.
5. **Low-risk doc/test cleanup (Wave 2C):** After approval, remove `cms-integration-review.txt`, `cms-review.txt`, `docs/audit/dashboard-axe.md`, `raw/axe-audit-results.json`, archive `phase-0..6` into one summary + update `PROGRESS.md`, wire `verify-cms.ts` (and decide `verify-backup-restore.mjs`), update `docs/CONTEXT.md`, `README.md`, and reconcile `AGENTS.md` palette/font/pill rules.
6. **Architecture decisions & Wave 3/4 decomposition:** Decide CMS runtime sync vs CLI-only export, Demo CMS retirement, `/developer` -> `/cms`, `POST /api/admin/developers` + `provision.ts`, `Pricing.tsx`, and unbuilt server-mode tabs (`Online Classroom`, `Digital ID`). Then split server vs demo dashboard bundles, decompose monoliths (`DashboardShell`, `DirectoryModule`, etc.), consolidate test harnesses / TS runner, prune dead exports and `globals.css`, fix `Reveal.tsx` / `CookieConsent.tsx` / `site.ts` casing, add `error.tsx`, and evaluate `gsap`.
7. **Full end-to-end verification pass:** Run live `cms:sync:verify`, `test:media`, `test:attendance-postgres`, `test:cms-sync`, `test:auth-http`, and server-mode Playwright + axe-core checks (desktop 1440px and mobile 390px) covering Wave 1 UI fixes, `CmsColorTokenGrid`, and all 4 roles.

## 10. Overall Cleanup Completion Assessment

- **General Repository Cleanup Completion: ~25% to 30% complete** (by scope/impact, not raw file count):
  - Zero-risk hygiene (Wave 0) and safe doc/script pruning (Wave 2A) are complete and committed (23 files + `scratch/` removed; net reduction across `02b2dc4`, `2739b3a`, and `64a6963` is roughly 1,750 lines excluding new execution docs).
  - Wave 1 UI/API bug fixes and Wave 2B `CmsColorTokenGrid` extraction are complete and committed.
  - However, the largest maintainability and complexity targets identified in `docs/cleanup-audit/` (~20,500 to 23,500 estimated removable/simplifiable lines across CMS 5-layer sync, Demo/Server dashboard bundle split, 4-portal monoliths, dead exports, schema aliases, `globals.css`, and duplicate test harnesses) **remain pending or deferred**. Out of 203 non-KEEP rows in `10_FILE_ACTION_MATRIX.csv`, roughly 145+ remain untouched.
- **Security Hardening Completion: Partially complete (Wave 1A local/mock only; Wave 1B pending):**
  - Wave 1A fixes (`SEC-01`, `SEC-02`, `SEC-03`, `SEC-06`, `SEC-09`, `SEC-10`, `SEC-12`, `ADM-09`, concurrency locks, `413`/`400` separation, `no-store` headers) exist as **uncommitted** local code passing mocked concurrency tests.
  - High/Medium security blockers (`SEC-04`, `SEC-05`, `SEC-07`, `SEC-08`, `SEC-11`, `DB-01`) remain unfixed.
- **Assessment Confidence: High.** Every completion claim, deletion, commit hash, package script, and pending finding above was cross-checked directly against Git history, `package.json`, `drizzle/`, and live file checks rather than trusting report prose alone.
- **Residual Uncertainty:** Live PostgreSQL state, hosted reverse-proxy settings, external media reachability, and server-mode browser rendering/axe accessibility were not executed in this documentation-only audit.
