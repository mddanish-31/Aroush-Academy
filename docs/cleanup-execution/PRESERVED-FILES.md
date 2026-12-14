# Deliberately Preserved Files (Phase 2 Scope Boundary)

These candidates appeared in the Phase 1 cleanup audit (`docs/cleanup-audit/`) and were intentionally left untouched in Phase 2 per explicit scope rules and approval gates.

## 1. Pre-Existing Untracked User & Audit Files

- `cms-integration-review.txt` (662 lines): Pre-existing untracked user file; explicitly prohibited from deletion.
- `cms-review.txt` (1,789 lines): Pre-existing untracked user file; explicitly prohibited from deletion.
- `docs/cleanup-audit/` (all 11 Phase 1 audit reports and action matrix CSV): Preserved intact per Phase 2 instructions.

## 2. CMS Sync, Fallback, Generated Source & Startup Files

Preserved untouched because Phase 2 strictly prohibits modifying `src/lib/cms/sync/`, `src/content/generated/`, `src/generated/cms/`, or `src/instrumentation.ts`:

- `src/instrumentation.ts`
- `src/lib/cms/sync/exportPublished.ts`
- `src/lib/cms/sync/mediaSync.ts`
- `src/lib/cms/sync/snapshot.ts`
- `src/lib/cms/sync/sourceExport.ts`
- `src/lib/cms/sync/startupSync.ts`
- `src/lib/cms/sync/syncService.ts`
- `src/lib/cms/sync/types.ts`
- `src/content/generated/index.ts`
- `src/content/generated/publishedHero.ts`
- `src/content/generated/publishedLanding.ts`
- `src/content/generated/publishedLegal.ts`
- `src/content/generated/publishedMedia.ts`
- `src/content/generated/publishedSite.ts`
- `src/generated/cms/published-content.json`
- `src/generated/cms/sync-manifest.json`
- `src/app/api/cms/sync/route.ts`
- `src/components/cms/sections/CmsSyncPanel.tsx`
- `scripts/cms-sync.ts`, `scripts/cms-sync-driver.mjs`, `scripts/cms-sync-http.mjs`, `scripts/verify-cms-sync.mjs`

## 3. `package.json`-Wired Scripts & Working Test Scripts

Deleting or altering these requires updating `package.json` or confirming whether developers still invoke them manually:

- `scripts/verify-auth-profile-browser.mjs` (referenced by `package.json` `"test:auth-profiles:browser"`)
- `scripts/db-test-phase-a.ts` (referenced by `package.json` `"db:test:phase-a"`)
- `scripts/cms-initial-content.ts` (standalone DB CMS seed helper; touches CMS/DB initialization)
- `scripts/verify-cms.ts` (working 391-line CMS unit and hygiene test suite)
- `scripts/verify-safety.mjs` (working 20-line request-safety test script; imports `readJsonBounded`)
- `scripts/verify-backup-restore.mjs` (working backup/restore test script)

## 4. Auth, Developer Provisioning, Portal Architecture & Database Files

Preserved untouched because Phase 2 prohibits changing auth/RBAC/session logic, portal architecture, database schemas/migrations, public design/content, or dependencies:

- `src/app/api/admin/developers/route.ts` and `src/lib/cms/provision.ts` (RBAC/developer provisioning)
- `src/app/developer/page.tsx` and `src/app/developer/preview/page.tsx`
- `src/components/dashboard/DashboardShell.tsx`, `ServerDashboardShell.tsx`, `DirectoryModule.tsx`, `AcademicSetupModule.tsx`, `AssessmentsModule.tsx`, `ClassroomModule.tsx`, `IdCardManagementModule.tsx`, `StudyMaterialsModule.tsx`, `ServerAccount.tsx`, `ServerSetup.tsx`
- `src/components/landing/Pricing.tsx`, `FinalCta.tsx`, `Reviews.tsx`, `DemoHomeRenderer.tsx`
- `src/components/common/DemoPageClientGate.tsx`, `Header.tsx`, `Footer.tsx`, `FooterIllustration.tsx`
- All Drizzle schema files (`src/db/schema/*.ts`), SQL migrations (`drizzle/*.sql`), and snapshots (`drizzle/meta/*`)
- `package.json` and `package-lock.json`
- All files under `docs/audit/` and `docs/backend/` and root `README.md` / `AGENTS.md` / `docs/CONTEXT.md`
