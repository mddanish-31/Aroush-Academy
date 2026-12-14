# 03 - Admin Portal Audit

Scope: server mode (production path). Demo-mode notes are marked separately because Demo is unreachable when `NODE_ENV === "production"` (`src/lib/auth/mode.ts:2`).

Legend for Status: Connected = UI calls a real API backed by PostgreSQL. Partial = connected but missing operations. Placeholder = UI only.

## 1. Module matrix

| Module | UI | API | Data | AuthZ | CRUD | States | Status |
|---|---|---|---|---|---|---|---|
| Dashboard and analytics | `ServerFees role="academy-admin"` (`ServerDashboardShell.tsx:104`) | `/api/fees` | `fee_*` | `academy-admin` (`ledger.ts:18`) | Read | Loading/error via `ServerFees.tsx:26` | Partial: no academic KPIs, ledger only |
| Student management | `ServerSetup.tsx:121-137` | `/api/admin/setup` | `students`, `enrollments` | `academy-admin` (`setup` route) | Update class/board, deactivate, enroll, pause. No create (comes from Registrations), no profile edit, no search | `role="alert"`, `role="status"` (`ServerSetup.tsx:72-74`) | Partial |
| Teacher management | `ServerAccount` provisioning + `ServerSetup.tsx:85-101` | `/api/admin/teachers`, `/api/admin/setup` | `users`, `teachers`, `teacher_subjects` | `academy-admin` | Create, qualification add/remove, deactivate. No edit, no reactivate | Yes | Partial |
| Parent management | `RegistrationsModule` approval | `/api/admin/registrations/[id]/approve` | `parents`, `parent_student_links` (`approve.ts:196` sets `is_verified: true`) | `academy-admin` | Create via approval only. No unlink, no edit, no list view | Yes | Partial |
| Admissions | `RegistrationsModule.tsx:103-317` | `/api/admin/registrations*`, `/api/public/academics` | `registrations` | `academy-admin` | List, approve, reject | Yes | Connected |
| Enquiries | CMS `CmsEnquiriesTab` | `/api/admin/enquiries` | `enquiries` | `academy-admin` | List, status, notes, delete, CSV | Yes | Connected |
| Batches and classes | `ServerSetup.tsx:76-120` | `/api/admin/setup` | `academic_*`, `batches` | `academy-admin` | Create, archive, reassign teacher. No rename, no capacity edit, no unarchive | Yes | Partial |
| Attendance oversight | `ServerAcademic view="attendance"` (`ServerAcademic.tsx:120-144`) | `/api/academic` GET | `attendance` | `readAcademic` admin branch (`read.ts:20-23`) | Read single day per batch. No range report, no export, no correction | Yes | Partial |
| Homework and study materials | `ServerMaterialsView` | `/api/academic/materials`, `/api/academic/homework` | `academic_posts`, `homework_submissions`, private disk | `materials.ts:17,106,231` | Create, update, delete, review | Yes | Connected |
| Fees, payments, receipts | `ServerFeeAdmin` via `ServerFees` | `/api/fees`, `/api/fees/payee`, `/api/fees/qr` | `fee_*`, `settings` | `academy-admin` | Obligation, cash, discount/waiver, review UPI, payee. No void, refund or printable receipt | Yes | Partial |
| Announcements | `ServerAcademic view="notices"` (`:171-202`) | `/api/academic` POST `post` | `academic_posts kind=notice` | `posts.ts:23` | Create only. Edit/delete blocked (`materials.ts:116,241` reject notices) | Yes | Partial |
| Timetable | `ServerAcademic view="timetable"` (`:146-158`) | `/api/academic` | `timetable_events` | `timetable.ts` | Create, cancel. No reschedule; cancel uses `window.prompt` (`:150`) | Partial | Partial |
| Examinations | `ServerAcademic view="results"` (`:204-214`) | `/api/academic` | `assessments`, `assessment_marks` | teacher only for create/mark/publish | Admin sees mark count only (`:210`) | Yes | Partial |
| Reports and exports | none in dashboard | `/api/admin/enquiries?format=csv` only | | | | | Missing |
| ID cards and directory | Digital Student IDs tab falls through to placeholder (`ServerDashboardShell.tsx:122-131`); Directory maps to `ServerSetup` | none | none | | | | Placeholder |
| Online classrooms | placeholder | none | none | | | | Placeholder |
| Audit logs | `ServerAuditLogs.tsx:39` | `/api/admin/audit-logs` | `audit_logs` | `requireCmsUser(true)` | Read, limit 120, no pagination | Yes | Connected |
| Settings and permissions | `ServerAccount`, CMS Account tab | `/api/admin/account`, `/api/admin/accounts`, `/api/admin/recovery` | `users` | `academy-admin` / `developer` | Profile edit, list accounts, recovery handoff. No suspend/reactivate, no role change | Yes | Partial |
| CMS management | link to `/cms` | `/api/cms*` | `cms_*` | `requireCmsUser` | Full | Yes | Connected (see 07) |

## 2. Findings

### ADM-01 Deactivating a teacher does not revoke access
- File: `src/lib/academy/setup.ts:124-131`; route `PATCH /api/admin/setup`.
- Evidence: only `teachers.status` is set to `inactive`; `users.status` and `sessions` untouched. `getSessionUser` checks only `users.status` (`src/lib/auth/session.ts:80`). Academic writes check `batches.teacher_id` only (`posts.ts:29-30`, `materials.ts:43-50`).
- Severity: High. Confidence: Confirmed (source).
- Impact: a removed teacher keeps reading rosters, marking attendance, uploading and publishing until every batch is reassigned.
- Fix: in the same transaction set `users.status = 'suspended'` (or require batch reassignment first) and delete that user's sessions; add `teachers.status = 'active'` to teacher ownership checks.
- Tests: new API test for deactivated teacher receiving 401/403 on `/api/academic` POST.

### ADM-02 Updating a student's class or board reactivates an inactive student
- File: `src/lib/academy/setup.ts:151`.
- Evidence: `status: input.status === "inactive" ? "inactive" : "active"`. The "Update student" form (`ServerSetup.tsx:126`) never sends `status`.
- Severity: High. Confidence: Confirmed.
- Impact: a deactivated or on-leave student silently becomes active; existing enrollments in old class/board batches are not touched.
- Fix: preserve current status unless explicitly changed; decide policy for enrollments when class/board changes.
- Tests: setup PATCH unit test with inactive student.

### ADM-03 Student deactivation does not revoke login or pause enrollments
- File: `src/lib/academy/setup.ts:142-156`.
- Evidence: updates `students.status` only.
- Severity: Medium. Confidence: Confirmed.
- Fix: suspend `users`, delete sessions, pause enrollments in the same transaction.

### ADM-04 Duplicate and dead-end navigation
- File: `src/components/dashboard/DashboardShell.tsx:101-116`, `ServerDashboardShell.tsx:108,121-131`.
- Evidence: two tabs render `RegistrationsModule`, two render `ServerSetup`; Online Classrooms and Digital Student IDs render "This module is currently unavailable in server mode."
- Severity: Medium (UX). Confidence: Confirmed.
- Fix: hide unimplemented tabs in server mode and merge duplicates.

### ADM-05 Admin cannot author assessments or correct attendance
- Files: `ServerAcademic.tsx:208,212` (teacher-only forms), `ServerAcademic.tsx:127-140` (admin sees read-only status).
- Severity: Medium. Confidence: Confirmed.
- Impact: if a teacher leaves, nobody can finish or publish their results or correct attendance.
- Fix: decide whether admin override is in scope; if yes extend `results.ts` and `markAttendance.ts` with an audited admin path.

### ADM-06 Notices cannot be edited or deleted
- File: `src/lib/academic/materials.ts:116,241`.
- Severity: Medium. Confidence: Confirmed.
- Fix: add notice PATCH/DELETE with author/admin authorization.

### ADM-07 Registration reject route returns raw error messages with 400
- File: `src/app/api/admin/registrations/[id]/reject/route.ts:52-55`.
- Evidence: `const message = error instanceof Error ? error.message : ...; status: 400`.
- Severity: Medium. Confidence: Confirmed.
- Impact: database errors may be echoed to the client and outages look like validation errors.
- Fix: map known domain errors, return 503 generic text otherwise.

### ADM-08 Registration approve maps all failures to 400
- File: `src/app/api/admin/registrations/[id]/approve/route.ts:54-56`.
- Severity: Low. Confidence: Confirmed.

### ADM-09 Registrations GET and public academics lack DB error handling
- Files: `src/app/api/admin/registrations/route.ts` (only `try` at line 19 for the origin check), `src/app/api/public/academics/route.ts` (no `try`).
- Severity: Low. Confidence: Confirmed. Impact: unhandled 500 on DB outage.

### ADM-10 Enrollment ignores batch capacity
- File: `src/lib/academy/setup.ts:81-93`.
- Severity: Low. Confidence: Confirmed.

### ADM-11 Admin email change keeps old verification timestamp
- File: `src/app/api/admin/account/route.ts:53-60`; login allows verified email (`src/lib/auth/login.ts:80`).
- Evidence: `email` updated without resetting `email_verified_at`; audit detail records only the name (`:82`); duplicate check reads only `err.code` (`:91`).
- Severity: Medium. Confidence: Confirmed.
- Fix: clear `email_verified_at` on change, include email in audit, read `err.cause?.code`.

## 3. Demo-mode notes (development only)
- `FeesModule.tsx:201` falls back to `students[0]` when the selected ledger student is missing (Low in production because Demo is unreachable).
- Hardcoded KPIs, empty close buttons and `DirectoryModule.tsx` size are documented in `docs/cleanup-audit/04_FOUR_PORTAL_AUDIT.md` and were not re-verified line by line in this session.
