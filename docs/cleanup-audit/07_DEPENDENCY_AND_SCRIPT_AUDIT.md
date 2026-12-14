# 07 - Dependency, Script, Scratch, Documentation, and QA-Output Audit

- **Audited Surface:** `package.json` (`75`L), `package-lock.json` (`7,993`L), all `22` declared packages (`10` runtime dependencies + `12` devDependencies), all `53` files in `scripts/` (`14,404`L), `6` files in `scratch/` (`571`L), `24` files in `docs/` (`4,363`L), `4` root text/markdown files, and `7` logs in `qa-output/` (`174,417` B / `2,427` lines).

---

## 1. Dependencies (`package.json` vs `package-lock.json`)

**Lockfile Parity:** Programmatic comparison confirms **100% parity** across all `10` `dependencies` and `12` `devDependencies` (`lockOnlyDeps: []`, `lockOnlyDev: []`).

| Package | Kind | Spec / Lock | Observed Code Consumers | Finding / Recommendation |
|---|---|---|---|---|
| `@neondatabase/serverless` | dep | `^1.2.0` / `1.2.0` | `src/db/index.ts`, `6` `scripts/db-*.ts`, `4` integration scripts | `KEEP` |
| `drizzle-orm` | dep | `^0.45.4` / `0.45.4` | `47` files in `src/`, `7` files in `scripts/` | `KEEP` |
| `gsap` | dep | `^3.15.1` / `3.15.1` | **ONLY 1 file in entire repo:** `src/components/common/FooterIllustration.tsx:4` | `INVESTIGATE` (P2): Replace 12 simple looping transforms with CSS `@keyframes` to drop client bundle weight and 1 runtime dependency |
| `lucide-react` | dep | `^1.59.0` / `1.59.0` | `52` files across `src/` | `KEEP` |
| `next` | dep | `^16.4.6` / `16.4.6` | Core framework (`80` files in `src/`, `5` scripts) | `KEEP` |
| `qrcode-svg` | dep | `^1.1.0` / `1.1.0` | `src/app/api/fees/qr/route.ts`, `DigitalIdCard.tsx`, `scripts/verify-digital-id.ts` | `KEEP` (also install check `@types/qrcode-svg`) |
| `react` | dep | `19.3.0` / `19.3.0` | Core React runtime (`103` files in `src/`) | `KEEP` |
| `react-dom` | dep | `19.3.0` / `19.3.0` | `0` explicit imports in `src/` (only `scratch/verify_module_render.mjs:5`), required peer dependency of `next` | `KEEP` (framework requirement) |
| `server-only` | dep | `^0.0.1` / `0.0.1` | `30` files (`src/db/index.ts`, `src/lib/*`) | `KEEP` |
| `ws` | dep | `^8.22.0` / `8.22.0` | `src/db/index.ts:4`, `8` scripts | `KEEP` |
| `@axe-core/playwright` | devDep | `^4.14.0` / `4.14.0` | **ONLY 1 import:** `scripts/qa-browser.mjs:2` | `INVESTIGATE` (P2): Tied to `qa-browser.mjs` |
| `tsx` | devDep | `^4.23.15` / `4.23.15` | `15` `package.json` scripts + `verify-cms-sync.mjs` | `SIMPLIFY` (P2): Overlaps `scripts/loader.mjs` + `--experimental-strip-types`; standardize onto one runner |
| `playwright`, `drizzle-kit`, `eslint`, `eslint-config-next`, `typescript`, `@types/*` (`5`) | devDep | Exact match | Actively used by CLI tools, TS compiler, ESLint, and Playwright suites | `KEEP` (note `@types/node` is `^20` while runtime Node is `v24.19.0`) |
| **Missing package:** `sharp` | N/A | Not installed | Imported by `scripts/compare-dashboard-regression.mjs:4` | Causes broken import error -> `REMOVE` `compare-dashboard-regression.mjs` |

---

## 2. `scripts/` (`53` Files, `14,404` Lines) Audit

### A. Unreferenced, Broken, or Redundant Scripts (Priority Cleanup Targets)

| File (Lines) | Status in `package.json` | Finding & Action | Priority |
|---|---|---|---:|
| `scripts/compare-dashboard-regression.mjs` (`114`L) | Unreferenced (`0` callers) | Imports uninstalled `sharp` (`:4`), targets hardcoded ports `3002/3001`, writes to `qa-output/regression`. -> `REMOVE` | P1 |
| `scripts/cms-initial-content.ts` (`18`L) | Unreferenced (`0` callers) | Inserts initial `cms_documents` row; redundant because `saveCmsDraft()` (`store.ts:161-168`) creates the initial row on first save. -> `REMOVE` | P1 |
| `scripts/verify-auth-profile-browser.mjs` (`151`L) | `test:auth-profiles:browser` | Explicitly marked broken/historical in `docs/backend/account-access.md:20` & `profile-identity.md:35` because its fabricated cookie fails SSR `/dashboard` auth. -> `REMOVE` | P1 |
| `scripts/db-test-phase-a.ts` (`265`L) | `db:test:phase-a` | Inserts `registrations` (`:136,144,159`) omitting `NOT NULL` columns added in `drizzle/0003` (`class_id`, `board_id`, `guardian_name`, `guardian_identifier`). -> `REMOVE` | P1 |
| `scripts/qa-browser.mjs` (`1,710`L) | `qa:browser` | Stale monolith checking `#what-we-teach` right after hero (`:987`, out of order), old color `#3E4337` (`:1094`), duplicate `MEDIA` URLs (`:1077-1089`), and `aroushh_` typo key. -> `SIMPLIFY` | P1 |
| `scripts/verify-safety.mjs` (`20`L) | Unreferenced (`0` callers) | Working unit test for `sameOrigin` + `readJsonBounded`. -> `MERGE` into `test:auth-profiles` or `package.json` | P2 |
| `scripts/verify-backup-restore.mjs` (`24`L) | Unreferenced (`0` callers) | Tests `pg_dump`/`pg_restore` via `attendance-integration/runtime.mjs`. -> `INVESTIGATE` (expose in `package.json` or drop) | P2 |
| `scripts/verify-cms.ts` (`391`L) | Unreferenced (`0` callers) | Passes cleanly (`VERIFY_CMS_EXIT=0`): validates CMS hydration, footer visibility matrix A-D, WCAG contrast, & dashes/emojis. -> `INVESTIGATE` (add `test:cms` script or merge with `test:content`) | P2 |
| `scripts/cms-sync-driver.mjs` (`31`L), `cms-sync-http.mjs` (`25`L), `verify-cms-sync.mjs` (`860`L) vs `scripts/attendance-integration/{configure-driver,http-server,server}.mjs` | Active (`test:cms-sync`, `test:attendance-postgres`) | Both suites copy-paste Neon WS configuration and Next.js workspace/server startup helpers. -> `MERGE` shared test server/driver helpers; simplify `verify-cms-sync.mjs` alongside CMS sync cleanup (`P2`) | P2 |
| `scripts/loader.mjs` (`41`L) | `11` scripts in `package.json` | Redundant alongside `tsx` (`15` scripts). -> `SIMPLIFY` | P2 |
| `scripts/cms-sync.ts` (`135`L) | `cms:export`, `cms:sync`, `cms:sync:verify` | Shrink to explicit `cms:export` (`DB -> published-content.json`) once runtime sync/TS codegen are retired -> `SIMPLIFY` | P1 |
| `scripts/db-test-auth.ts` (`193`L), `db-test-admissions.ts` (`577`L), `dev-test-server.mjs` (`73`L), `test-auth-http.mjs` (`231`L) | `db:test:*`, `dev:test-server`, `test:auth-http` | Partially overlap `verify-attendance-postgres.mjs` (`account-cases.mjs`, `http-cases.mjs`), though targeted at `TEST_DATABASE_URL`. -> `INVESTIGATE` | P2 |
| `scripts/verify-browser-qa-flows.ts` (`662`L) | `test:browser-qa` | Pure-JS fee/material/audit simulation overlapping `verify-fees.ts` & `verify-audit-logs.ts`. -> `MERGE` | P3 |

### B. Remaining Healthy Scripts (`KEEP` - 33 Files)

- All `13` active test modules under `scripts/attendance-integration/` (`academic-cases`, `account-cases`, `browser-cases`, `browserLauncher`, `fee-browser`, `fee-cases`, `fixtures`, `http-cases`, `materials-cases`, `runtime`, `schema-cases`, `setup-browser`, `setup-cases`) + `verify-attendance-postgres.mjs`.
- Operational & unit test scripts: `db-migrate-test.ts`, `db-ping.ts`, `db-seed.ts`, `scrypt-timing.ts`, `verify-attendance-api.mjs`, `verify-attendance.ts`, `verify-audit-logs.ts`, `verify-auth-profile-client.mjs`, `verify-auth-profiles.mjs`, `verify-content.ts`, `verify-contrast.ts`, `verify-cross-portal.ts`, `verify-digital-id.ts`, `verify-examinations.ts`, `verify-fees.ts`, `verify-media-urls.ts`, `verify-online-classes.ts`, `verify-timetable.ts`.

---

## 3. `scratch/` (`6` Files), Root Dumps (`2` Files), `qa-output/` (`7` Logs), and `docs/` (`24` Files)

1. **`scratch/` (`6` files, `571`L) -> `REMOVE ALL` (P1):** Unreferenced Task 01/03/11 scripts (`verify_demo_storage.mjs`, `verify_downloads.mjs`, `verify_full_website.mjs`, `verify_module_render.mjs`, `verify_production_homepage.mjs`, `verify_roadmap_consistency.mjs`) referencing deleted `RolesOverview.tsx`, `homepageContent.ts`, removed `ROADMAP_ITEMS`, dead `studyMaterialDownload.ts`, and removed emojis/em-dashes.
2. **Root `.txt` diff dumps (`2` files, `2,451`L, `187.5 KB`) -> `REMOVE ALL` (P0):** Untracked `cms-integration-review.txt` (`662`L) and `cms-review.txt` (`1,789`L).
3. **`qa-output/*.log` (`7` files, `2,427` lines, `174.4 KB`) -> `REMOVE ALL` (P2):** Gitignored generated local test logs.
4. **`docs/` (`24` files) & `README.md` (`142`L) & `AGENTS.md` (`23`L):**
   - `README.md` (`SIMPLIFY`, P1) & `docs/CONTEXT.md` (`SIMPLIFY`, P1): Both falsely state no DB or `/api` exists and list an outdated palette (`#F5F5F7`/`#007AFF` or Navy/Teal) and outdated file counts.
   - `AGENTS.md` (`INVESTIGATE`, P1): Directs agents to stale `docs/CONTEXT.md` (`:13`) and specifies `#2F4156`/`#567B8D` palette (`:18`) while `globals.css`/`defaults.ts` use `#823F2D`/`#F6F2EA`/`#3E4337`.
   - `docs/audit/raw/axe-audit-results.json` (`383`L, P2), `docs/audit/{RULES.md,contrast-incomplete.md,dashboard-axe.md}` (P3), and `docs/backend/implementation-progress.md` (`15`L, superseded by `implementation-report-2026-11-15.md`, P3) -> **`REMOVE`** (5 obsolete docs).
   - `docs/audit/phase-0-inventory.md` through `phase-6-cross.md` (`7` Oct 2026 logs) -> **`MERGE`** into single archived audit summary (`P3`).
   - `docs/backend/schema-plan.md` (`1,479`L) -> **`SIMPLIFY` / mark as superseded design proposal** (documents 42 unbuilt/renamed tables vs 27 actual tables in `src/db/schema/`).
   - **Keep:** `docs/CMS-SYNC-AUDIT.md`, `docs/audit/AUDIT_REPORT.md`, `docs/audit/PROGRESS.md`, `docs/audit/FOUR_PORTAL_INTEGRATION_REPORT.md`, `docs/backend/{academy-setup,account-access,central-fees,profile-identity,implementation-report-2026-11-15}.md`.
