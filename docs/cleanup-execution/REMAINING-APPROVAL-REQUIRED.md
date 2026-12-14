# Remaining Candidates Requiring Explicit User Approval (Waves 2-4)

None of the items below were deleted or refactored in Phase 2 because they require explicit user sign-off or touch areas strictly prohibited in Wave 0 + Wave 1.

## 1. Pre-Existing Untracked Root Diff Dumps

- `cms-integration-review.txt` (662 lines) - `REMOVE` candidate in `10_FILE_ACTION_MATRIX.csv` (wait for user confirmation to delete).
- `cms-review.txt` (1,789 lines) - `REMOVE` candidate in `10_FILE_ACTION_MATRIX.csv` (wait for user confirmation to delete).

## 2. CMS Sync, Dual Snapshot, Developer Route & Demo CMS Simplification

Requires user approval before touching CMS architecture, `src/instrumentation.ts`, `src/lib/cms/sync/`, `src/content/generated/`, or `src/generated/cms/`:

- Replace runtime multi-file sync + local `.aroush-cms-media/` mirroring + startup sync with explicit CLI export (`src/instrumentation.ts`, `src/lib/cms/sync/exportPublished.ts`, `mediaSync.ts`, `snapshot.ts`, `sourceExport.ts`, `startupSync.ts`, `syncService.ts`, `types.ts`, `src/app/api/cms/sync/route.ts`, `src/components/cms/sections/CmsSyncPanel.tsx`, `src/generated/cms/sync-manifest.json`, `src/content/generated/*`).
- Consolidate duplicate route `/developer` (`src/app/developer/page.tsx`) onto `/cms` and review `/developer/preview`.
- Remove or wire dead `POST /api/admin/developers` (`src/app/api/admin/developers/route.ts` + `src/lib/cms/provision.ts`).
- Consolidate `CmsWorkspace.tsx` (1,316L), `CmsFooterManager.tsx` (1,026L), `CmsFooterDesignPanel.tsx` / `CmsDesignTab.tsx` color grids, `CmsFaqEnquiryEditor.tsx` (539L), `CmsPagesManager.tsx` (`showInNav` / `navGroupId` / `ogImageUrl`), `publicContent.ts` / `pagesMapper.ts`, `landing.ts` / `site.ts` / `hero.ts` / `defaults.ts`, and `CmsEnquiriesTab.tsx` / `CmsAccountTab.tsx`.
- Decide whether to retain or remove standalone seed script `scripts/cms-initial-content.ts`.

## 3. Obsolete / Duplicate Test Scripts & `package.json` Cleanup

- Remove stale scripts (`scripts/verify-auth-profile-browser.mjs`, `scripts/db-test-phase-a.ts`) and remove/update their `package.json` entries (`"test:auth-profiles:browser"`, `"db:test:phase-a"`).
- Wire or remove unreferenced test scripts (`scripts/verify-cms.ts`, `scripts/verify-safety.mjs`, `scripts/verify-backup-restore.mjs`).
- Deduplicate overlapping test helpers (`scripts/attendance-integration/configure-driver.mjs` + `cms-sync-driver.mjs`; `http-server.mjs` + `cms-sync-http.mjs`; `scripts/attendance-integration/server.mjs` + `verify-cms-sync.mjs`; `scripts/db-test-admissions.ts` / `db-test-auth.ts` / `test-auth-http.mjs` / `verify-browser-qa-flows.ts`).
- Standardize TypeScript script execution (`scripts/loader.mjs` vs `--import tsx`) and prune stale `scripts/qa-browser.mjs` (1,710L).

## 4. Dormant Landing Components, Shared UI, CSS & Unused Types

- Remove or formalize dormant gated landing sections: `src/components/landing/Pricing.tsx` (B2B SaaS mockup, `showPricing: false`), `FinalCta.tsx`, `Reviews.tsx`, and demo-only wrappers (`DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`).
- Simplify `Header.tsx` (1,201L), `Footer.tsx` (486L), `FooterIllustration.tsx` (`gsap` evaluation, only if dependency removal/animation refactor is approved), `CookieConsent.tsx` (`aroushh_` key typo + dialog focus trap), `Reveal.tsx`, `src/app/globals.css` (1,616L: prune dead classes/vars), and `src/app/page.tsx` (`connection()` gating + robots/sitemap `canonicalBaseUrl`).
- Prune unused exported types/constants in `src/types/index.ts`, `src/content/types.ts`, `src/data/classroomData.ts`, `src/data/enrollmentFeeData.ts`, `src/lib/attendanceCalculations.ts`, `src/lib/academic/access.ts`, `src/lib/studyMaterialStorage.ts`, `src/lib/timetableUtils.ts`, `src/lib/demoStorage.ts`.

## 5. Auth & Four-Portal Architecture Refactors

- Split `ServerDashboardShell.tsx` cleanly from 4,778-line `DashboardShell.tsx` and 5,994-line demo `DirectoryModule.tsx` (requires explicit approval; fixes duplicate `Registrations` / `Registration Approvals` mapping and demo-only tabs on server portals).
- Address demo vs server portal parity decisions for `AssessmentsModule.tsx` (3,696L), `ClassroomModule.tsx` (1,820L), `IdCardManagementModule.tsx` (2,023L), `StudyMaterialsModule.tsx` (2,750L), `TimetableModule.tsx` (2,103L), `FeesModule.tsx` (3,160L), `AttendanceModule.tsx` (1,275L), `DigitalIdCard.tsx`, `ServerSetup.tsx`, and `ServerAccount.tsx`.
- Extract shared helpers for `RegisterForm.tsx` (1,268L), `LoginForm.tsx` (665L), `AuthContext.tsx` (406L), `src/proxy.ts`, and academic routes (`academic/route.ts`, `homework/route.ts`, `materials/route.ts`, `materials/[id]/download/route.ts`).

## 6. Database Schema Alignment, API Polish & Documentation Hygiene

- `INVESTIGATE` (P1): `drizzle/meta/_journal.json` lists migrations `0010..0013` while snapshots stop at `0009`, plus `src/db/schema/cms.ts` and `academic.ts` miss 7 `CHECK` constraints defined in `0010..0013` SQL migrations, and `src/db/schema/admissions.ts` retains unreferenced `account_invitations` table (`INVITATION_*` enums).
- API improvements outside `readJsonBounded` / `/api/fees/qr` scope: `admin/registrations/route.ts` (pagination / try-catch / `GET` origin check), `admin/registrations/[id]/approve` & `reject` (standardize error envelopes), `public/academics/route.ts` (try-catch DB guard), `admin/enquiries` + `enquiries/route.ts` (`LIMIT 500` query consolidation & enquiry rate-limit storage).
- Documentation cleanup & `AGENTS.md` / `docs/CONTEXT.md` palette reconciliation (`#2F4156`/`#567B8D` doc drift vs `#823F2D`/`#F6F2EA`/`#3E4337` CSS), outdated `README.md`, `docs/audit/*`, and `docs/backend/{implementation-progress,schema-plan,attendance-read}.md`.
