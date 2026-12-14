# 02 - Files Removed or Preserved in Wave 2A

## A. Files Removed (5 Files)

| File Path | Type / Size | Evidence & Safety Rationale |
|---|---|---|
| `docs/audit/contrast-incomplete.md` | 45 lines / 7,028 B | `0` external references across repository; 45-row table from deleted `qa-output/qa-dev.txt` (Oct 27, 2026) evaluated against deprecated `#1D1D1F`/`#555558` colors where all 45 rows resolved as overlap false positives. Replaced by `npm run test:contrast`. |
| `docs/audit/RULES.md` | 19 lines / 3,343 B | `0` external references (`RULES.md` only referenced in self lines 7-8); temporary Oct 26, 2026 audit rules targeting `frontend-redesign`, `#F5F5F7`/`#007AFF` palette, and deleted `qa-output/audit/`. Superseded by `AGENTS.md`. |
| `docs/backend/implementation-progress.md` | 14 lines / 1,594 B | `0` references anywhere; brief Nov 15, 2026 status note deferring to separate delivery report `docs/backend/implementation-report-2026-11-15.md` (`226` lines), which records complete Phases 1-6 evidence. |
| `scripts/verify-auth-profile-browser.mjs` | 150 lines / 7,351 B | Historical mock browser test injecting synthetic `aroush_session=isolated-fixture` cookie; SSR `/dashboard` guard rejects the cookie. Marked historical/unusable in `docs/backend/account-access.md` and `profile-identity.md` and superseded by `npm run test:attendance-postgres`. Removed alongside `package.json` `"test:auth-profiles:browser"`. |
| `scripts/db-test-phase-a.ts` | 264 lines / 10,776 B | `0` code/doc references outside `package.json` `"db:test:phase-a"`. Lines `136, 144, 159` run `INSERT INTO registrations (name, identifier, password_hash, role, status)` missing required `NOT NULL` columns (`class_id`, `board_id`, `guardian_name`, `guardian_identifier`) in `src/db/schema/admissions.ts:16-23`. Superseded by `db:test:auth`, `db:test:admissions`, and `test:attendance-postgres`. |

## B. Audit Artifacts Intentionally Preserved (2 Files)

| File Path | Type / Size | Reason Preserved |
|---|---|---|
| `docs/audit/dashboard-axe.md` | 30 lines / 2,748 B | Repo-wide inspection showed it holds unique Oct 27, 2026 `qa-dev.txt` root-cause measurements (`287 PASS, 83 FAIL`; 190 `color-contrast` including 87 muted-text uses in `AssessmentsModule.tsx`; 126 `select-name` across `DirectoryModule` 17, `AssessmentsModule` 16, `StudyMaterialsModule` 12, `TimetableModule` 10; 41 `label-content-name-mismatch` on `TimetableEventCard.tsx:62,71`) not recorded in `phase-6-cross.md` or `AUDIT_REPORT.md`. |
| `docs/audit/raw/axe-audit-results.json` | 382 lines / 13,358 B | Explicitly referenced by `docs/audit/phase-6-cross.md:10`, and holds raw Oct 26 per-route/per-role incomplete-node counts and rule IDs omitted from summary tables. Preserved alongside unchanged `phase-6-cross.md` so audit history stays unbroken. |

## C. Historical Audit Logs Intentionally Preserved (8 Files)

Actual files present under `docs/audit/`:

- `docs/audit/PROGRESS.md` (10 lines)
- `docs/audit/phase-0-inventory.md` (206 lines)
- `docs/audit/phase-1-public.md` (109 lines)
- `docs/audit/phase-2-auth.md` (137 lines)
- `docs/audit/phase-3-setup.md` (122 lines)
- `docs/audit/phase-4-learning.md` (145 lines)
- `docs/audit/phase-5-money-admin.md` (192 lines)
- `docs/audit/phase-6-cross.md` (188 lines)

*(Note: the Wave 2A prompt listed nominal names `phase-1-duplicates.md` through `phase-5-quality.md`; the actual repository filenames above are all indexed by `docs/audit/PROGRESS.md` and preserved intact.)*

## D. Safety & Protected Files Preserved Untouched

- `scripts/verify-safety.mjs` (registered in `package.json` as `"test:safety"`, script body unchanged)
- `cms-integration-review.txt` (pre-existing untracked user file)
- `cms-review.txt` (pre-existing untracked user file)
- All source files under `src/`, Drizzle files under `drizzle/`, and CMS/auth/portal scripts outside Wave 2A.
