# 13 - Prioritized Remediation Roadmap

Proposal only. Do NOT execute any wave until explicitly approved.

## Wave 1 - Security and data-integrity blockers (no schema changes)
1. **Fix `redeemCredential` global DoS** (`src/lib/auth/credentials.ts:62`): replace `redeem:global` hard lockout with per-IP + per-token-hash limits (SEC-01).
2. **Centralize client IP parsing** (`src/lib/auth/requestSafety.ts`): add `getClientIp(request)` validating and slicing to 45 chars; replace all 7 inline `x-forwarded-for` reads (SEC-02, SEC-10).
3. **Bound multipart uploads** (`academic/materials/route.ts:32`, `academic/homework/route.ts:38`, `cms/media/route.ts:29`): reject oversized `Content-Length` and cap stream bytes before `formData()` (SEC-03, STU-06, CMS-06).
4. **Fix teacher/student deactivation and status regression** (`src/lib/academy/setup.ts:124-156`): preserve student status on class/board edit; suspend `users`, revoke `sessions`, pause `enrollments` on deactivation; check `teachers.status === 'active'` in academic writes (ADM-01, ADM-02, ADM-03, TCH-01, SEC-04, SEC-05).
5. **Fix `FILE_SIGNING_SECRET` fail-open fallback** (`src/lib/academic/downloadToken.ts:8-18`): fail fast in production if missing or <16 chars (STU-01, SEC-07).
6. **Fix admin email verification reset and error mapping** (`admin/account/route.ts:44-60,91`; `registrations/[id]/reject/route.ts:52-55`; `registrations/route.ts`; `public/academics/route.ts`; `assignments/route.ts:21-22`; `academic/read.ts:15,31`) (ADM-07, ADM-09, ADM-11, SEC-06, SEC-09, SEC-12).

Regression tests to add with Wave 1: mocked-DB API tests for `/api/auth/credential`, `/api/admin/setup`, `/api/academic` (deactivated teacher, `developer` 403), `/api/admin/account`, multipart size limits, and `getClientIp`.

## Wave 2 - Cross-portal correctness and lifecycle fixes (no schema changes)
1. Clear `feedback`, `reviewed_by_id`, `reviewed_at` on homework resubmission; move `previous` check into transaction; clean up submission files when homework is deleted (STU-02, STU-03, STU-04).
2. Fix material download author-after-reassignment and draft-download mismatch; default student submissions to `attachment` (SEC-08, SEC-11, TCH-03).
3. Return teacher remarks in `readAcademic`; attribute admin batch notices to admin, not `batch.teacherName` (TCH-02, GAP-01).
4. Finance guards: require `enrollments.status === "active"` on obligation creation, account for pending submissions against balance, tighten `isDate` upper bound, lowercase UUID compare in `payerStudent` (PAR-02, PAR-03, GAP-02).
5. Fix `markAttendance.ts:32` remark update and lower date bound; return 404 on missing `cancelTimetable` (TCH-04).
6. CMS hygiene: canonical key-sorted comparison in `content.ts:201-202`, skip sync on draft page save (`pagesStore.ts:207-208`), wrap `updateMediaAssetMeta` in transaction, stop redirecting `/cms` and `/developer` to `/login` on DB outage (CMS-02, CMS-03, CMS-04, CMS-05).

## Wave 3 - Test coverage and Drizzle safety (operational hygiene)
1. Align `drizzle/meta/` snapshots with migrations `0010..0013` and mirror missing SQL `CHECK` constraints in TS schema (DB-01; see `docs/cleanup-audit/06_BACKEND_DATABASE_AND_API_AUDIT.md`).
2. Add mocked-DB API tests for `/api/academic/materials`, `/api/academic/homework`, download tokens, `/api/fees*`, `/api/admin/registrations*`.
3. Add a server-mode Playwright smoke + axe suite covering all 4 roles at 390px and 1440px (replaces Demo-only `qa:browser` blind spot).
4. Schedule cleanup of expired `sessions`, old `login_attempts`, and used `password_reset_tokens` (SEC-15); exclude `payee:%` and `enquiry:%` from login IP lockouts (SEC-14).

## Wave 4 - Portal UX, missing CRUD, and CMS simplification (product decisions required)
1. Hide or implement `"Online Classroom(s)"` and `"Digital Student ID(s)"` in server mode; merge duplicate Admin tabs (`Registrations`/`Registration Approvals`, `Directory`/`Academic Setup`) (ADM-04, PAR-05).
2. Add edit/delete for notices and draft assessments; timetable reschedule UI replacing `window.prompt`; per-field mark save feedback; searchable Directory (ADM-05, ADM-06, TCH-05, TCH-06, TCH-07).
3. Add parent-child link management, printable fee receipt, academic/fee CSV exports, fee void/refund, notifications (PAR-01, GAP-03).
4. Add dashboard overview KPIs for all 4 roles (STU-07, PAR-06).
5. Optimize `getCmsSyncReport` metadata-only path (CMS-01) and decide deployment stance on boot-time FS sync (CMS-11) and Demo-mode retirement (`DashboardShell.tsx` split).
6. Align `AGENTS.md` palette documentation, `CmsSyncPanel.tsx` `#2F4156`, `ArousH`/`Aroush` casing, and `CookieConsent` key typo (CMS-09).

## Dependencies and sequencing
- Wave 1 has zero schema changes and unblocks safe live acceptance testing.
- Wave 2 depends on Wave 1's shared `getClientIp` and error-mapping helpers.
- Wave 3 item 1 (Drizzle snapshots) MUST complete before any future `npm run db:generate`.
- Wave 4 items require product decisions before coding.
