# 06 - Items Requiring Explicit User Approval

Nothing in repository files was modified or deleted during Phase 3. All categories below require explicit user authorization before execution because they involve user-owned files, `package.json`, protected subsystems, or content/product choices.

## 1. User-Created Untracked Files
- `cms-integration-review.txt` (`661` lines; currently open in user editor)
- `cms-review.txt` (`1,788` lines)
- **Question:** Delete both untracked git diff dumps, or keep them for your review?

## 2. Historical Documentation Cleanup
- Delete 5 obsolete docs (`docs/audit/contrast-incomplete.md`, `dashboard-axe.md`, `RULES.md`, `raw/axe-audit-results.json`, `docs/backend/implementation-progress.md`).
- Merge 7 Oct 26, 2026 phase logs (`docs/audit/phase-0-inventory.md` .. `phase-6-cross.md`) and update `docs/audit/PROGRESS.md`.
- **Question:** Approve archiving/removing historical October/November 2026 audit notes?

## 3. Broken Scripts & `package.json` Updates
- Delete broken scripts `scripts/verify-auth-profile-browser.mjs` and `scripts/db-test-phase-a.ts` and remove `"test:auth-profiles:browser"` and `"db:test:phase-a"` from `package.json`.
- Wire `scripts/verify-safety.mjs` into `package.json`.
- Decide on `scripts/cms-initial-content.ts` (keep for manual local seed vs delete).
- Consolidate duplicated Neon WebSocket / local Next server harness scripts across `scripts/cms-sync-{driver,http}.mjs`, `verify-cms-sync.mjs`, and `scripts/attendance-integration/{configure-driver,http-server,server}.mjs`.

## 4. Protected CMS Synchronization Architecture (`16` Files + `demoClient` Group)
- Consolidating `src/instrumentation.ts`, `src/lib/cms/sync/*`, `src/content/generated/*`, `sync-manifest.json`, `/api/cms/sync`, `CmsSyncPanel.tsx` into a single CLI snapshot workflow (affects CMS publish behavior and offline fallback).
- Retiring or retaining Demo CMS (`src/lib/cms/demoClient.ts`, `DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`).
- Reconciling baseline content drift (`src/content/{hero,landing,site}.ts` vs `src/lib/cms/defaults.ts`) and key-order-independent `hydrateCmsContent()` check (`content.ts:201-203`).

## 5. Protected Auth / Admin Provisioning & Route Decisions
- Consolidate `src/app/developer/page.tsx` onto `/cms` (requires updating `src/app/dashboard/page.tsx:24`, `authTypes.ts:124`, `store.ts:83`).
- Decide fate of `POST /api/admin/developers` (`src/app/api/admin/developers/route.ts` + `src/lib/cms/provision.ts`): delete as unreferenced OR wire developer account creation UI into `ServerAccount.tsx`.

## 6. Protected Academic Portal API Routes & Legal/UI Merges
- Consolidate shared identity/error/FormData helper across the 4 Academic API routes (`src/app/api/academic/{route,homework/route,materials/route,materials/[id]/download/route}.ts`).
- Consolidate `src/components/landing/Pricing.tsx` (decommission SaaS pricing toggle from CMS & `WebsiteSections.tsx` vs keep dormant).
- Extract shared wrapper for `/terms` & `/privacy` (`src/app/terms/page.tsx` + `src/app/privacy/page.tsx`) and shared `<CmsColorTokenGrid>` across `CmsFooterDesignPanel.tsx` & `CmsDesignTab.tsx`.

## 7. Outside Wave 2 Scope (Tracked in `09_SAFE_CLEANUP_ROADMAP.md` for Waves 3-4)
- Four-portal shell/module decomposition (`DashboardShell.tsx`, `ServerDashboardShell.tsx`, `DirectoryModule.tsx`, `AssessmentsModule.tsx`, `FeesModule.tsx`, `StudyMaterialsModule.tsx`, `RegisterForm.tsx`, `Header.tsx`).
- Drizzle snapshot repair (`0010..0013`), `CHECK` constraint parity (`cms.ts`, `academic.ts`), and `account_invitations` / unused schema alias cleanup.
- `globals.css` dead selector/variable pruning and `gsap` (`FooterIllustration.tsx`) evaluation.
