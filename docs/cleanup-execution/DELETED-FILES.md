# Deleted Files Inventory (Wave 0)

All 18 files below were removed during Wave 0 after verifying zero runtime, build, or `package.json` dependencies.

| Path | Git Status Prior to Deletion | Size / Lines | Reason for Deletion | References & Evidence Checked |
|---|---|---|---|---|
| `public/images/classroom_hero.jpg` | Tracked | 841,797 B (binary) | Unused legacy image asset | 0 references in `src/` or `scripts/`; only cited in outdated `README.md` |
| `src/styles/tokens.ts` | Tracked | 3,673 B / 150 lines | Dead design tokens module | 0 static/dynamic imports anywhere in `src/`, `scripts/`, or config files |
| `src/components/dashboard/BatchesModule.tsx` | Tracked | 16,171 B / 341 lines | Dead legacy batch component | 0 imports in `src/` (`DashboardShell.tsx` uses `AcademicSetupModule` / `ServerSetup`); only referenced by deleted `scratch/verify_full_website.mjs` |
| `src/lib/studyMaterialDownload.ts` | Tracked | 2,229 B / 74 lines | Dead download helper | 0 imports in `src/` or `scripts/`; only imported by deleted `scratch/verify_downloads.mjs` and `scratch/verify_full_website.mjs` |
| `scratch/verify_demo_storage.mjs` | Tracked | 5,813 B / 132 lines | Obsolete scratch check | 0 references in `package.json`, `src/`, or `scripts/` |
| `scratch/verify_downloads.mjs` | Tracked | 5,460 B / 138 lines | Obsolete scratch script | 0 references in `package.json`, `src/`, or `scripts/`; tested dead `studyMaterialDownload.ts` |
| `scratch/verify_full_website.mjs` | Tracked | 6,988 B / 104 lines | Obsolete scratch script | 0 references in `package.json`, `src/`, or `scripts/`; asserted removed template strings and dead modules |
| `scratch/verify_module_render.mjs` | Tracked | 1,054 B / 28 lines | Obsolete scratch check | 0 references in `package.json`, `src/`, or `scripts/`; asserted removed emoji strings |
| `scratch/verify_production_homepage.mjs` | Tracked | 5,751 B / 93 lines | Broken obsolete script | 0 references; read deleted `RolesOverview.tsx` and `homepageContent.ts` |
| `scratch/verify_roadmap_consistency.mjs` | Tracked | 3,657 B / 70 lines | Broken obsolete script | 0 references; checked removed `ROADMAP_ITEMS` |
| `scripts/compare-dashboard-regression.mjs` | Tracked | 4,421 B / 113 lines | Unreferenced broken visual diff script | 0 references in `package.json`, `src/`, or `scripts/`; imports uninstalled `sharp` and targets hardcoded ports `3002`/`3001` |
| `qa-output/attendance-postgres-server.log` | Untracked (gitignored) | 97,359 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from historical local Postgres test run |
| `qa-output/cms-sync-server-1.log` | Untracked (gitignored) | 22,205 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |
| `qa-output/cms-sync-server-2-restart.log` | Untracked (gitignored) | 21,846 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |
| `qa-output/cms-sync-server-3-offline.log` | Untracked (gitignored) | 9,619 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |
| `qa-output/cms-sync-server-3b-unreachable.log` | Untracked (gitignored) | 248 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |
| `qa-output/cms-sync-server-4-fail-export.log` | Untracked (gitignored) | 7,711 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |
| `qa-output/cms-sync-server-5-retry.log` | Untracked (gitignored) | 15,429 B | Disposable runtime log | Ignored by `.gitignore`; output artifact from `verify-cms-sync` run |

Also removed empty directory `scratch/` after verifying all 6 files inside it were deleted.
