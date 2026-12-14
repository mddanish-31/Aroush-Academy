# 11 - Test Coverage and Verification

Commit audited: `64a6963 refactor(cms): consolidate color token grid`.

## 1. Offline checks executed in this session

All commands below ran in the read-only sandbox with exit code 0:

| Command | Result | What it actually exercises |
|---|---|---|
| `npm run typecheck` | Exit 0 | TypeScript `tsc --noEmit` |
| `npm run lint` | Exit 0 (0 errors, 6 warnings) | ESLint; 6 `@next/next/no-img-element` warnings in Demo files (`DigitalIdCard.tsx:368`, `FeesModule.tsx:2226,2499,2658`, `IdCardManagementModule.tsx:1040,1612`) |
| `npm run test:safety` | Exit 0 | `scripts/verify-safety.mjs` (`Safety request boundary checks passed`) |
| `npm run test:auth-profiles` | Exit 0 | `verify-auth-profiles.mjs` (mock Drizzle DB on `getCurrentIdentity`) + `verify-auth-profile-client.mjs` (`loadServerIdentity`) |
| `npm run test:attendance` | Exit 0 (16/16) | Demo-mode `attendanceCalculations` pure library checks |
| `npm run test:attendance-api` | Exit 0 (5 PASS lines) | Real `GET /api/attendance` handler over mock Drizzle DB (student/parent isolation, dates, errors, demo-mode block) |
| `npm run test:timetable` | Exit 0 (20/20) | Demo-mode timetable utility checks |
| `npm run test:online-classes` | Exit 0 (10 PASS lines) | Demo-mode online class utility checks |
| `npm run test:examinations` | Exit 0 (22 PASS lines) | Demo-mode assessment/visibility checks |
| `npm run test:cross-portal` | Exit 0 (17 PASS lines) | Demo-mode cross-portal fixture checks |
| `npm run test:digital-id` | Exit 0 (7 PASS lines) | Demo-mode ID card checks |
| `npm run test:audit-logs` | Exit 0 (15 PASS lines) | Demo-mode `auditService` checks |
| `npm run test:fees` | Exit 0 | Demo-mode fee fixture/calculation checks |
| `npm run test:browser-qa` | Exit 0 (15/15) | In-memory workflow simulation (`verify-browser-qa-flows.ts`; does NOT launch a browser) |
| `npm run test:content` | Exit 0 | Public copy, media IDs, dash/emoji/placeholder checks |
| `npm run test:contrast` | Exit 0 | Static CSS token WCAG contrast ratios |
| `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts` | Exit 0 | CMS hydration, validation, theme, footer visibility matrix, dash/emoji/comment scan |
| `npm run cms:sync:verify` | Exit 0 | `ok: true`, `snapshotValid: true`, `sourceGeneratedValid: true`, `publishedVersion: 13`, `sourceExportedVersion: 13`, `status: snapshot_fallback`, `dbAvailable: false` |

## 2. Existing scripts NOT executed in this session

Skipped per read-only / offline rules (require network, running server, database, or Playwright):
- `npm run test:media` (`verify-media-urls.ts`, 59L): sends HTTP HEAD requests to Unsplash.
- `npm run test:attendance-postgres` (`verify-attendance-postgres.mjs`, 63L): embedded Postgres integration.
- `npm run test:cms-sync` (`verify-cms-sync.mjs`, 786L): spawns DB, copies `src/`, runs Next server + Playwright.
- `npm run db:test:auth` (`db-test-auth.ts`, 161L), `npm run db:test:admissions` (`db-test-admissions.ts`, 505L), `npm run db:migrate:test` (`db-migrate-test.ts`, 38L), `npm run db:ping` (`db-ping.ts`, 54L): database operations.
- `npm run test:auth-http` (`test-auth-http.mjs`, 205L): requires `.env.local` and running server.
- `npm run qa:browser` (`qa-browser.mjs`, 1498L): requires running server and Playwright.
- `scripts/verify-backup-restore.mjs` (22L): creates embedded Postgres databases and runs `pg_dump`/`pg_restore`.
- `npm run build`: not re-run during Phase 4 (last run succeeded in Wave 2B before commit `64a6963`).

## 3. Verification classification by portal and area

| Area | Status | Reason |
|---|---|---|
| Type safety, lint, request safety boundary | Verified by automated test | Passed this session |
| Identity scoping (`/api/auth/me` profile logic) | Verified by automated test (mocked DB) | `test:auth-profiles` passed |
| `GET /api/attendance` ownership and validation | Verified by automated test (mocked DB) | `test:attendance-api` passed |
| CMS schema, footer matrix, Wave 2B files | Verified by automated test (offline) | `verify-cms.ts` and `cms:sync:verify` passed; live DB publish not verified |
| Public copy and static CSS token contrast | Verified by automated test | `test:content` and `test:contrast` passed |
| Admin, Teacher, Student, Parent server UIs | Verified by source inspection only | No server-mode UI or API tests beyond `/api/attendance` |
| Materials upload, homework submit/review, download tokens | Verified by source inspection only | Zero automated tests |
| Fees API, QR, payee, setup, registrations, academic POST/PATCH | Verified by source inspection only | Zero mocked-DB API unit tests in `package.json` |
| Live DB publish-to-public CMS flow | Not verified | Sandbox has no DB (`dbAvailable: false`) |
| Live browser responsiveness & axe on server portals | Not verified | `qa:browser` predates server-mode portals |

## 4. Highest-priority coverage gaps

1. **No API tests for 33 of 34 routes**: only `GET /api/attendance` has a handler test (`verify-attendance-api.mjs`). Missing: `/api/academic*` (including teacher isolation, materials upload, homework resubmit, download tokens), `/api/fees*`, `/api/admin/setup`, `/api/admin/account`, `/api/admin/registrations*`, `/api/auth/credential` (rate limits and XFF), `/api/cms*`.
2. **Demo-only test skew**: 9 `test:*` scripts (`attendance`, `timetable`, `online-classes`, `examinations`, `cross-portal`, `digital-id`, `audit-logs`, `fees`, `browser-qa`) test pure Demo-mode fixtures and utilities that do not execute in production.
3. **Missing role/lifecycle tests**: deactivated teacher/student access, inactive student class/board update, `developer` access to `/api/academic` and `/api/assignments`, parent-child link tampering on `/api/fees` and `/api/academic`.
4. **Missing multipart/IP boundary tests**: oversized `formData()`, 0-byte uploads, `X-Forwarded-For` >45 chars.
5. **Missing server-mode E2E & axe checks**: `qa:browser` targets Demo mode; no automated check verifies `ServerDashboardShell` on desktop/mobile or axe contrast.
6. **Drizzle snapshot drift**: `drizzle/meta/` contains `0000..0009_snapshot.json` while migrations reach `0013` (listed this session). Running `db:generate` risks broken migration diffs; no check guards this.
