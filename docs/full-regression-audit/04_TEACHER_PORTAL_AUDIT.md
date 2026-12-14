# 04 - Teacher Portal Audit

Server-mode tabs: `DashboardShell.tsx:117-126` plus "Student remarks" and "Account" (`ServerDashboardShell.tsx:54`). Fee tabs are filtered out for teachers (`ServerDashboardShell.tsx:54`).

## 1. Module matrix

| Module | UI | API | AuthZ (source) | Status |
|---|---|---|---|---|
| Assigned batches and subjects | `ServerAssignments role="teacher"` | `GET /api/assignments` | `teachers.id = profile.id AND teachers.status = 'active'` (`assignments/route.ts:33`) | Connected |
| Student lists | same | same | Active enrollments in owned batches (`:36-38`); `studentId` param forbidden (`:29`) | Connected; no `.limit()` |
| Attendance mark and edit | `ServerAcademic.tsx:120-144` | `POST /api/academic action=attendance` | `markAttendance.ts` owned batch + enrolled student, version and reason | Connected |
| Homework create and publish | `ServerMaterialsView` | `POST/PATCH /api/academic/materials` | `materials.ts:48` batch owner; edit/delete require author and owned batch (`:118-126`, `:243-251`) | Connected |
| Homework review | `ServerMaterialsView` | `PATCH /api/academic/homework` | owned active batch (`materials.ts:418-425`) | Connected |
| Study material uploads | `ServerMaterialsView.tsx:197` | `POST /api/academic/materials` multipart | as above + `validateUploadFile` (ext, MIME, magic bytes, 15 MB) | Connected |
| Timetable | `ServerAcademic.tsx:146-158` | `/api/academic` timetable/cancelTimetable | advisory lock per teacher | Connected; no reschedule |
| Announcements | `ServerAcademic.tsx:171-202` | `/api/academic action=post kind=notice` | teacher must supply owned batch (`posts.ts:26,30`) | Connected; create only |
| Tests and marks | `ServerAcademic.tsx:204-214` | `assessment`, `mark`, `publishAssessment` | owned batch | Connected; no draft delete |
| Student progress and remarks | `ServerAcademic.tsx:216-220` | `action=remark` | owned batch + enrolled student (`posts.ts:39-45`) | Partial (see TCH-02) |
| Overview | `ServerAcademic view="overview"` | `/api/academic` | | Connected (counts only) |
| Online Classroom | placeholder | none | | Placeholder |
| Profile and account | `ServerAccount` | `/api/auth/change-password` | self | Connected (password only) |

## 2. Isolation verification

- Read scope: `readAcademic` teacher branch filters `batches.teacher_id = profile.id` (`src/lib/academic/read.ts:24-27`) and rejects a foreign `batchId` (`:33`). Verified by source inspection.
- Draft visibility: teachers see published posts plus their own drafts (`read.ts:61-62`).
- Download: token is bound to user, resource and scope (`downloadToken.ts:59`) and re-authorized in `authorizeAndReadDownload` (`materials.ts:456-571`).
- Automated coverage: `npm run test:attendance` Case 2 and Case 3 passed in this session, but they exercise Demo-mode library code (`scripts/verify-attendance.ts`), not `/api/academic`. No API-level teacher isolation test exists.

## 3. Findings

### TCH-01 Deactivated teacher retains all write access
- See ADM-01. Files: `setup.ts:124-131`, `posts.ts:29-30`, `materials.ts:43-50`, `read.ts:24-27`. `assignments/route.ts:33` is the only teacher query that checks `teachers.status`.
- Severity: High. Confidence: Confirmed.

### TCH-02 Teachers cannot see remarks they write
- File: `src/lib/academic/read.ts:130` returns remarks only when `studentId` is set (student/parent).
- UI: `ServerAcademic.tsx:218` therefore always shows "No remarks are available." for teachers.
- Severity: Medium. Confidence: Confirmed.
- Fix: for teachers, return remarks for the active batch roster authored by them.

### TCH-03 Material author keeps download access after batch reassignment
- File: `src/lib/academic/materials.ts:525,538` (`post.author_id === actor.id` short-circuits batch ownership).
- Severity: Low. Confidence: Confirmed. Inconsistent with `readAcademic`, which hides those posts.

### TCH-04 Attendance remark update dropped when status unchanged
- File: `src/lib/academic/markAttendance.ts:32` (reported by delegated inspection; line not re-read in this session).
- Severity: Low. Confidence: Likely.

### TCH-05 Timetable cancel uses `window.prompt`
- File: `ServerAcademic.tsx:150`.
- Severity: Low (accessibility, no validation feedback). Confidence: Confirmed.

### TCH-06 Marks saved on blur with no per-field feedback
- File: `ServerAcademic.tsx:208` (`onBlur` submits; only the shared status line reports results).
- Severity: Low. Confidence: Confirmed.

### TCH-07 Notice and draft assessment cannot be corrected
- Files: `materials.ts:116,241`; no assessment delete in `results.ts` (per delegated inspection).
- Severity: Medium. Confidence: Confirmed for notices, Likely for assessments.
