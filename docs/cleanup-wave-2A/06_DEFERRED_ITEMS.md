# 06 - Items Deferred from Wave 2A

All items below were intentionally preserved unchanged in Wave 2A and await separate user approval in future waves.

## 1. Preserved From Wave 2A Candidates (Audit Traceability)
- `docs/audit/phase-0-inventory.md` (`206`L), `phase-1-public.md` (`109`L), `phase-2-auth.md` (`137`L), `phase-3-setup.md` (`122`L), `phase-4-learning.md` (`145`L), `phase-5-money-admin.md` (`192`L), `phase-6-cross.md` (`188`L), and `docs/audit/PROGRESS.md` (`10`L) - deferred so chronological Oct 26, 2026 audit records and checklist links stay intact.
- `docs/audit/raw/axe-audit-results.json` (`382`L) - preserved because `docs/audit/phase-6-cross.md:10` references it and stores unique per-route incomplete-node detail.
- `docs/audit/dashboard-axe.md` (`30`L) - preserved because it contains unique Oct 27, 2026 module-level axe root-cause metrics (`AssessmentsModule` muted-text count, bare `<select>` counts, `TimetableEventCard` aria-label mismatch).

## 2. Pre-Existing Untracked User Files (Explicitly Protected)
- `cms-integration-review.txt` (`661`L)
- `cms-review.txt` (`1,788`L)

## 3. Excluded Wave 2B / Wave 3 / Wave 4 Cleanup & Consolidation Candidates
- **Next low-risk non-portal merges (`Wave 2B` candidate):**
  - Share wrapper between `src/app/terms/page.tsx` and `src/app/privacy/page.tsx`.
  - Share `<CmsColorTokenGrid>` between `CmsFooterDesignPanel.tsx` and `CmsDesignTab.tsx`.
  - Consolidate duplicated Neon WS driver / local Next test server helpers across `scripts/cms-sync-{driver,http}.mjs`, `verify-cms-sync.mjs`, and `scripts/attendance-integration/{configure-driver,http-server,server}.mjs`.
  - Decision on dormant `src/components/landing/Pricing.tsx` and `scripts/cms-initial-content.ts`.
- **Protected Auth / Developer Route Decisions:**
  - `/developer` to `/cms` route consolidation (`src/app/developer/page.tsx`, `dashboard/page.tsx`, `authTypes.ts`, `proxy.ts`, `next.config.ts`, `store.ts`).
  - `POST /api/admin/developers` + `src/lib/cms/provision.ts` disposition.
  - `src/lib/auth/authGuard.ts` vs client/server boundaries.
- **Protected Academic / Portal / DB / CMS Sync Waves:**
  - Shared `src/lib/academic/apiHelper.ts` across the 4 Academic API routes.
  - CMS synchronization architecture (`src/instrumentation.ts`, `src/lib/cms/sync/*`, `src/content/generated/*`, `sync-manifest.json`, `/api/cms/sync`, `CmsSyncPanel.tsx`, `demoClient.ts`).
  - Four-portal shell/module monolith decomposition (`DashboardShell.tsx`, `ServerDashboardShell.tsx`, `DirectoryModule.tsx`, etc.).
  - Drizzle schema `CHECK` constraints (`0010..0013`), missing snapshots, `account_invitations`, `globals.css` pruning, and `gsap` evaluation.
