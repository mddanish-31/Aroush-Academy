# 05 - Student Portal Audit

Server-mode tabs: `DashboardShell.tsx:127-138` plus "Student remarks" and "Account".

## 1. Module matrix

| Module | UI | API | Ownership enforcement | Status |
|---|---|---|---|---|
| Dashboard summary | `ServerAcademic view="overview"` (`ServerAcademic.tsx:108-118`) | `GET /api/academic` | `studentFor` forces own profile (`access.ts:27-29`) | Connected (counts only, no attendance % or fee balance) |
| Profile | header name (`ServerDashboardShell.tsx:84`) | `GET /api/auth/me` | session | Read-only; no profile edit |
| Attendance | `ServerAttendance.tsx:27` | `GET /api/attendance` | own record only; foreign `studentId` returns 403 | Connected |
| Homework and submissions | `ServerMaterialsView` | `GET /api/academic`, `POST /api/academic/homework` | published homework in active enrolled batch (`materials.ts:305-315`) | Connected |
| Study materials and downloads | `ServerMaterialsView.tsx:155` | `/api/academic/materials/[id]/download?token=` | token + enrollment re-check (`materials.ts:548-557`) | Connected |
| Timetable | `ServerAcademic view="timetable"` | `/api/academic` | enrolled batches only (`read.ts:28-31`) | Connected (agenda list, last 30 days onward) |
| Announcements | `ServerAcademic view="notices"` | `/api/academic` | audience `all` or `students`; batch or global (`read.ts:57-58`) | Connected |
| Fees and payments | `ServerFees role="student"` | `/api/fees`, `/api/fees/qr` | `payerStudent` own id (`ledger.ts:23-26`) | Connected; no proof upload, no printable receipt |
| Progress and results | `ServerAcademic view="results"` | `/api/academic` | published assessments only (`read.ts:125`), own marks (`:129`) | Connected |
| Remarks | `ServerAcademic view="remarks"` | `/api/academic` | own remarks (`read.ts:130`) | Connected |
| Notifications | none | none | | Missing (no notification system) |
| Online Classroom, Digital Student ID | placeholder | none | | Placeholder |

## 2. Upload visibility and download authorization (requested focus)

Trace (source inspection, server mode):
1. Teacher uploads: `POST /api/academic/materials` -> `createAcademicMaterial` validates batch ownership (`materials.ts:43-50`), saves file to private disk (`fileStorage.ts:125-134`), inserts `academic_posts` with `storage_key` and `status` (`materials.ts:58-92`).
2. Student list: `readAcademic` selects posts where `batch_id` is in the student's active enrollments and `status = 'published'` (`read.ts:28-31,55-64`); file rows get a 300 s HMAC token bound to the student's user id (`read.ts:70-73`, `downloadToken.ts:20-30`).
3. Download: route requires a session (`download/route.ts:18-21`), verifies token user/resource/scope/expiry (`materials.ts:464-471`), then re-checks enrollment (`materials.ts:548-557`), reads only keys matching `^(materials|submissions)/<uuid>.<ext>$` (`fileStorage.ts:82-86`) and serves with `nosniff` and `private, no-store` (`download/route.ts:33-42`).

Result: correct audience and authorized downloads are enforced in code. Not verified at runtime in this session (requires PostgreSQL and a running server).

## 3. Findings

### STU-01 Download links break across instances or restarts without `FILE_SIGNING_SECRET`
- File: `src/lib/academic/downloadToken.ts:8-18`.
- Evidence: falls back to a random per-process key in `globalThis`.
- Severity: Medium. Confidence: Confirmed.
- Impact: 403 "Invalid download token" when the listing and download requests hit different processes.
- Fix: require the secret in production (fail fast at boot) and document it in `.env.example`.

### STU-02 Homework resubmission leaves stale review data
- File: `src/lib/academic/materials.ts:336-350`.
- Evidence: update sets `status: "submitted"` but never clears `feedback`, `reviewed_by_id`, `reviewed_at`.
- Severity: Medium. Confidence: Confirmed.
- Impact: student and teacher see old feedback attached to a new answer.

### STU-03 Homework submission race and orphaned files
- File: `src/lib/academic/materials.ts:322-331` (previous row read and file write outside the transaction).
- Severity: Low. Confidence: Confirmed (pattern); runtime impact Needs runtime verification.

### STU-04 Deleting homework orphans submission files
- File: `src/lib/academic/materials.ts:253-283` removes the post file only; submission files remain on disk and become unreachable (`:483-485` returns 404 once the post is soft-deleted).
- Severity: Low. Confidence: Confirmed.

### STU-05 Due date never enforced
- `due_on` stored (`materials.ts:36`) but `submitHomework` does not compare it.
- Severity: Low (policy decision). Confidence: Confirmed.

### STU-06 Unbounded multipart buffering
- File: `src/app/api/academic/homework/route.ts:38` (`await request.formData()` with no size precheck).
- Severity: High (any student can trigger memory pressure). Confidence: Confirmed (pattern). See SEC-03.

### STU-07 Student overview lacks attendance and fee figures
- File: `ServerAcademic.tsx:108-118`.
- Severity: Low (UX). Confidence: Confirmed.
