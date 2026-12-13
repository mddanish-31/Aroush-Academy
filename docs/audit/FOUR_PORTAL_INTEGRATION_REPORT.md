# AROUSH ACADEMY - FOUR-PORTAL INTEGRATION AUDIT REPORT

Date: 2026-12-13
Branch: frontend-redesign (working tree inspected read-only during audit)
Scope: Complete end-to-end audit across Academy Admin, Teacher, Student, and Parent portals (database schemas, migrations, API routes, authentication, permissions, private storage, server components, and demo components).

---

## 1. Executive Summary

Aroush Academy currently operates two distinct dashboard implementations behind `src/components/dashboard/DashboardShell.tsx` (`lines 220, 283-286`):

1. **Server Mode** (`ServerDashboardShell.tsx`, `Server*.tsx`, `RegistrationsModule.tsx`, backed by PostgreSQL via Drizzle ORM and `/api/*` route handlers): Implements real HTTP-only cookie sessions, PostgreSQL persistence, scrypt password hashing, academic setup (`academic_classes`, `academic_boards`, `academic_subjects`, `teacher_subjects`, `batches`, `enrollments`), central fee obligations/cash/manual UPI review/receipts (`fee_*`), read-only attendance (`attendance`), teacher attendance marking + timetable conflict checks + draft/published marks + student remarks + text-only `academic_posts`.
2. **Demo Mode** (`DemoDashboardShell` in `DashboardShell.tsx` + 15 client modules backed by `useDemoStorage` in `sessionStorage`/`localStorage` + IndexedDB + static mock arrays in `src/data/*`): Provides broader visual modules (Digital ID Cards, Online Classroom, Mock Exams with client-side MCQs, Merit Certificates, Fee Proof Image Upload, Study Materials binary simulation, Audit Log viewer) that are largely absent or stubbed as `"unavailable"` in `ServerDashboardShell`.

### Critical Architectural and Integration Takeaways

- **Study Materials End-to-End Breakage (Reported Bug)**:
  - In **Server Mode**, file uploads, private object storage, draft/publish workflow, edit/unpublish/delete actions, and time-limited authorized downloads do not exist (`ServerAcademic.tsx:140` explicitly displays `"File attachments are unavailable until private storage is configured."`). `academic_posts` (`src/db/schema/academic.ts:36-50`) stores plain text `title` and `body` only, with no publication status, no file metadata, and no storage keys. Furthermore, `scripts/db-seed.ts` (`lines 161-289`) seeds demo users without batches or enrollments, and `readAcademic` (`src/lib/academic/read.ts:28-34`) drops non-notice posts when `batchId` is null or the student has no active batch enrollments.
  - In **Demo Mode**, `Teacher` KPI (`DashboardShell.tsx:580-594, 1650`) and `isMaterialVisibleToRole` (`src/lib/studyMaterialStorage.ts:493-504`) count all materials owned by or matching the teacher's subject (3 seeded + 1 upload = 4 published resources), while Student/Parent visibility (`studyMaterialStorage.ts:506-550`) enforces strict exact string `classGrade` and `batchName` matching. Because `SAMPLE_BATCHES` (`dashboardModulesData.ts:797-808`) labels `"Batch Alpha (Class IX-X)"` with `classGrade: "Class X"`, a Class IX student (`std-105`) enrolled in that batch sees 0 resources; any batch-scoped upload outside Taha's exact batch or when `currentStudentId` is unset or enrollments are non-active results in 0 resources. Separate browsers/tabs without shared `localStorage` also fail to sync demo uploads.
- **Server-Mode API Split (`isServerAuthMode` vs `NEXT_PUBLIC_AUTH_MODE`)**:
  - `src/lib/auth/mode.ts:1-3`, `AuthContext.tsx:59`, `DashboardShell.tsx:220`, and `/api/auth/login|logout|me|change-password` treat `NODE_ENV === "production"` as server mode, whereas 17 academic, fee, setup, registration, teacher, and account API routes plus `RegistrationsModule.tsx:55` strictly require `process.env.NEXT_PUBLIC_AUTH_MODE === "server"` and return `404 not_found` or `null` even in production builds if `NEXT_PUBLIC_AUTH_MODE` is not `"server"`.
- **Server-Mode Feature Gaps**: Online Classroom, Digital Student IDs, Merit Certificates, Homework Submissions, Student Online Assessments, Payment Proof Uploads, Admin Attendance Oversight, Admin Fee Receipt Printing, and Admin UI Audit Log viewer are missing or render `"This module is currently unavailable for your account"` in `ServerDashboardShell.tsx:118-131`.
- **Demo-Mode Security and Identity Bugs**:
  - Client-side MCQ mock exams store answer keys (`correctOptionIndex`) in `localStorage` (`src/data/mockExamData.ts:37`) and allow Parent accounts to submit exams under the student's ID (`AssessmentsModule.tsx:2143-2153, 2356-2367`).
  - `FeesModule.tsx:195` falls back to `students[0]` if `studentId` does not match, leaking another student's ledger.
  - `DigitalIdCard.tsx:33` defaults missing cards to `"approved"` and `DashboardShell.tsx:3579` lets Parents print unapproved IDs.
  - Hardcoded KPIs (`DashboardShell.tsx:97-127, 1696, 1770, 1779`), hardcoded names (`NoticesModule.tsx:103`, `AttendanceModule.tsx:380`, `DashboardShell.tsx:907,3556,3567`), and blank close/clear buttons (`DashboardShell.tsx:4484`, `AuditLogsModule.tsx:440`, `StudyMaterialsModule.tsx:1805`) degrade correctness and accessibility.

---

## 2. Four-Portal Feature Inventory

Legend: `[SERVER+DEMO]` implemented in both; `[SERVER ONLY]`; `[DEMO ONLY]`; `[MISSING/STUB]` placeholder or unavailable message in Server Mode.

### A. Academy Admin Portal

| Feature | Server Mode Reference | Demo Mode Reference | Status |
|---|---|---|---|
| Overview & Fee Ledger | `ServerDashboardShell.tsx:103`, `ServerFees.tsx`, `ServerFeeAdmin.tsx` | `DashboardShell.tsx:225, 1826, 2562`, `FeesModule.tsx` | `[SERVER+DEMO]` (Demo KPIs static) |
| Student Directory | `ServerSetup.tsx:121-138` (select/edit class, board, deactivate) | `DirectoryModule.tsx:1-5993` | `[SERVER PARTIAL]` (No full student drawer/search/export in Server Mode) |
| Faculty Management | `ServerAccount.tsx:56-63` + `ServerSetup.tsx:85-100` | `DirectoryModule.tsx` + `AcademicSetupModule.tsx` | `[SERVER+DEMO]` |
| Admissions & Registration Approvals | `ServerDashboardShell.tsx:117`, `RegistrationsModule.tsx` (`/api/admin/registrations*`) | `RegistrationApprovalsModule.tsx` (in-memory/localStorage) | `[SERVER+DEMO]` (`RegistrationsModule` gated on `NEXT_PUBLIC_AUTH_MODE === "server"`) |
| Academic Setup (Classes, Boards, Subjects) | `ServerSetup.tsx:76-84` (`/api/admin/setup`) | `AcademicSetupModule.tsx:88-230` | `[SERVER+DEMO]` |
| Batch Creation & Reassignment | `ServerSetup.tsx:102-120` | `AcademicSetupModule.tsx:232-300` (`BatchesModule.tsx` unmounted) | `[SERVER+DEMO]` |
| Subject Enrolments | `ServerSetup.tsx:132-136` | `DirectoryModule.tsx:468-598` | `[SERVER+DEMO]` |
| Attendance Oversight | `ServerDashboardShell.tsx` omits admin attendance (`110-112, 126-131` -> unavailable!) | `AttendanceModule.tsx` (`role="academy-admin"`) | `[MISSING IN SERVER]` |
| Timetable Management | `ServerDashboardShell.tsx:113`, `ServerAcademic.tsx:116-128` | `TimetableModule.tsx` | `[SERVER+DEMO]` |
| Study Material Management | `ServerAcademic.tsx:129-140` (text only; file uploads unavailable; no edit/delete/draft) | `StudyMaterialsModule.tsx` | `[SERVER PARTIAL]` (Broken for files/lifecycle) |
| Homework & Assignments | `ServerAcademic.tsx:131-138` (text + due date only; no submissions view) | Not separate in demo (`StudyMaterialsModule` type `"Assignment"`) | `[MISSING SUBMISSIONS]` |
| Tests, Examinations & Results | `ServerDashboardShell.tsx:115, 126` (Tab `"Examinations"` not matched -> unavailable!) | `AssessmentsModule.tsx`, `ExamCertificateModal.tsx` | `[MISSING IN SERVER]` |
| Merit Certificates | None | `AssessmentsModule.tsx:527-665`, `ExamCertificateModal.tsx` | `[DEMO ONLY]` |
| Fee Ledger & UPI Verification | `ServerFeeAdmin.tsx:1-77`, `/api/fees`, `/api/fees/payee` | `FeesModule.tsx` | `[SERVER+DEMO]` (No proof upload in Server Mode) |
| Payment Receipts | `ServerFeeAdmin.tsx:70` (text list only, no printable voucher) | `FeeReceiptModal.tsx` | `[SERVER PARTIAL]` |
| Notices & Circulars | `ServerAcademic.tsx:129-139` (coupled with study materials/homework) | `NoticesModule.tsx` | `[SERVER+DEMO]` |
| Parent Account Management | `RegistrationsModule.tsx`, `/api/admin/registrations/[id]/approve`, `/api/admin/recovery` | `RegistrationApprovalsModule.tsx` + `DirectoryModule` | `[SERVER+DEMO]` |
| Digital Student ID Management | `ServerDashboardShell.tsx:118-131` (Tab `"Digital Student IDs"` -> unavailable) | `IdCardManagementModule.tsx`, `DigitalIdCard.tsx` | `[DEMO ONLY]` |
| Online Classroom | `ServerDashboardShell.tsx:118-131` (Tab `"Online Classrooms"` -> unavailable) | `ClassroomModule.tsx` | `[DEMO ONLY]` |
| Audit Logs | `/api/admin/audit-logs` consumed inside `CmsAccountTab.tsx:58-73` only (Dashboard `"Audit Logs"` tab renders unavailable!) | `AuditLogsModule.tsx` | `[SERVER PARTIAL]` (No dashboard Audit tab in Server Mode) |
| Reports & Exports | `/api/admin/enquiries?format=csv` in CMS only | `AuditLogsModule.tsx:157` JSON export | `[MISSING ACADEMIC/FEE EXPORTS]` |
| Account & Security Settings | `ServerAccount.tsx` (password change, teacher provision, recovery handoff) | None in DemoDashboardShell | `[SERVER ONLY]` |
| Website CMS Link | `ServerDashboardShell.tsx:102` -> `/cms` | `DashboardShell.tsx:2608-2615` | `[SERVER+DEMO]` |

### B. Teacher Portal

| Feature | Server Mode Reference | Demo Mode Reference | Status |
|---|---|---|---|
| Teacher Dashboard & Overview | `ServerDashboardShell.tsx:53, 126-129` (Overview shows "currently unavailable") | `DashboardShell.tsx:584-613, 1616-1653, 1833-2456` | `[MISSING IN SERVER]` |
| Assigned Students & Batches | `ServerDashboardShell.tsx:107`, `ServerAssignments.tsx` | `DashboardShell.tsx:1833-2350` | `[SERVER+DEMO]` |
| Attendance Marking & Corrections | `ServerAcademic.tsx:97-115` | `AttendanceModule.tsx` | `[SERVER+DEMO]` |
| Timetable & Sessions | `ServerAcademic.tsx:116-128` | `TimetableModule.tsx` | `[SERVER+DEMO]` |
| Online Classroom | `ServerDashboardShell.tsx:118-131` -> unavailable | `ClassroomModule.tsx` | `[DEMO ONLY]` |
| Study Material Uploads, Edit, Publish/Unpublish | `ServerAcademic.tsx:129-140` (text create only; no files, no draft, no edit/delete) | `StudyMaterialsModule.tsx` | `[BROKEN/INCOMPLETE]` |
| Homework Creation & Submissions Review | Text homework only (`posts.ts:13-27`); no student submission review | Type `"Assignment"` only | `[MISSING SUBMISSIONS]` |
| Tests Creation, Marks Entry & Result Publishing | `ServerAcademic.tsx:142-150` (create draft, blur-save mark, publish) | `AssessmentsModule.tsx` | `[SERVER+DEMO]` (Server lacks online tests & delete) |
| Student Remarks | `ServerDashboardShell.tsx:53, 116`, `ServerAcademic.tsx:152-156` | Not implemented in demo | `[SERVER ONLY]` |
| Notices | `ServerAcademic.tsx:131-139` (`posts.ts:21-25` allows batch-scoped notice, rejects global `403`) | `NoticesModule.tsx` (hardcodes author `"Azhar Sir (Faculty)"`) | `[SERVER+DEMO]` |
| Student Progress & Fee Standing | Hidden cleanly (`ServerDashboardShell.tsx:53`, `academic-cases.mjs`, `fee-cases.mjs`) | Student detail modal shows subject fee standing (`DashboardShell.tsx:4165-4421`) | `[SERVER SCOPED]` |
| Account Settings | `ServerAccount.tsx` (password change) | None | `[SERVER ONLY]` |

### C. Student Portal

| Feature | Server Mode Reference | Demo Mode Reference | Status |
|---|---|---|---|
| Dashboard & Statistics | `ServerDashboardShell.tsx:126-131` ("Overview" renders unavailable) | `DashboardShell.tsx:656-671, 1655-1701, 2634-3405` (Attendance KPI hardcoded `"96.0%"`) | `[MISSING IN SERVER]` |
| Student Identity | `ServerDashboardShell.tsx:120-124` (name + admission number) | `DashboardShell.tsx:2660-2760` + `DigitalIdCard` | `[SERVER+DEMO]` |
| Enrolled Subjects & Assigned Batches | `ServerAssignments.tsx` (`/api/assignments`) | `DashboardShell.tsx:2810-3072` | `[SERVER+DEMO]` |
| Online Classroom | `ServerDashboardShell.tsx:118-131` -> unavailable | `ClassroomModule.tsx` | `[DEMO ONLY]` |
| Study Materials & Downloads | `ServerAcademic.tsx:129-140` (mixed text posts; no file download) | `StudyMaterialsModule.tsx` (Class/batch filter blocks students -> 0 visible bug) | `[BROKEN IN BOTH]` |
| Homework View & Submission | Text-only in `ServerAcademic.tsx:131`; NO submission form/table | None | `[MISSING SUBMISSIONS]` |
| Timetable | `ServerAcademic.tsx:116-128` (agenda list only) | `TimetableModule.tsx` (weekly grid) | `[SERVER+DEMO]` |
| Attendance History | `ServerAttendance.tsx` (`/api/attendance`) | `AttendanceModule.tsx` | `[SERVER+DEMO]` |
| Tests, Marks & Online Exams | `ServerAcademic.tsx:142-151` ("Online exam attempts are currently unavailable") | `AssessmentsModule.tsx` (answer key exposed in storage) | `[SERVER MARKS ONLY]` |
| Certificates | None | `AssessmentsModule.tsx` + `ExamCertificateModal` | `[DEMO ONLY]` |
| Notices & Circulars | `ServerAcademic.tsx:130-131` (mixed into posts list) | `NoticesModule.tsx` | `[SERVER+DEMO]` |
| Fee Obligations, UPI Payment & Receipts | `ServerFeePayer.tsx` (QR, clipboard, UPI reference submit, text receipt list) | `FeesModule.tsx` + `FeeReceiptModal` | `[SERVER+DEMO]` (Server lacks proof upload & printable receipt) |
| Digital Student ID | `ServerDashboardShell.tsx:118-131` -> unavailable | `DigitalIdCard.tsx` (in Overview & tab) | `[DEMO ONLY]` |
| Account Settings | `ServerAccount.tsx` (change password) | None | `[SERVER ONLY]` |

### D. Parent Portal

| Feature | Server Mode Reference | Demo Mode Reference | Status |
|---|---|---|---|
| Parent Dashboard & Statistics | `ServerDashboardShell.tsx:126-131` ("Overview" renders unavailable) | `DashboardShell.tsx:1742-1824` (Fee `"Rs.2,900 Paid"` and Attendance `"96.5%"` hardcoded) | `[MISSING IN SERVER]` |
| Linked Children & Sibling Switching | `ServerDashboardShell.tsx:55-56, 88-99` (`#workspace-child` selector) | `DashboardShell.tsx:674-690` (NO switcher UI, picks first child only or `std-101`) | `[SERVER+DEMO BROKEN]` |
| Child Profile | `ServerDashboardShell.tsx:120-124` | `DashboardShell.tsx:3516-3586` (hardcodes `"Mrs. Amina Rahman"` & `"AA-2026-101"`) | `[SERVER+DEMO]` |
| Enrolled Subjects | `ServerAssignments.tsx` | `DashboardShell.tsx:3588-3850` | `[SERVER+DEMO]` |
| Study Materials | `ServerAcademic.tsx:129-140` (shares student view gaps) | `StudyMaterialsModule.tsx` (shares 0-visible bug) | `[BROKEN IN BOTH]` |
| Homework & Submissions Oversight | Text-only in `ServerAcademic.tsx`; no submission state | None | `[MISSING SUBMISSIONS]` |
| Timetable | `ServerAcademic.tsx:116-128` | `TimetableModule.tsx` | `[SERVER+DEMO]` |
| Attendance | `ServerAttendance.tsx` | `AttendanceModule.tsx` (hardcodes `"Taha Rahman"` at line 380) | `[SERVER+DEMO]` |
| Test Results, Marks & Progress | `ServerAcademic.tsx:142-156` (marks + `Student remarks`) | `AssessmentsModule.tsx` (dangerously allows parent to submit student mock exam!) | `[SERVER+DEMO]` |
| Notices | `ServerAcademic.tsx:130-131` | `NoticesModule.tsx` | `[SERVER+DEMO]` |
| Fee Obligations, UPI & Receipts | `ServerFeePayer.tsx` | `FeesModule.tsx` | `[SERVER+DEMO]` |
| Digital ID | `ServerDashboardShell.tsx:118-131` -> unavailable | `DigitalIdCard.tsx` (`DashboardShell.tsx:3579` unguarded print) | `[DEMO ONLY]` |
| Account Settings | `ServerAccount.tsx` | None | `[SERVER ONLY]` |

---

## 3. Database and API Architecture

### PostgreSQL Schema (`src/db/schema/*` and `drizzle/0000` to `0012`)

1. `identity.ts`: `users`, `sessions`, `login_attempts`, `password_reset_tokens`. Supports scrypt hashes, role enum (`academy-admin`, `developer`, `teacher`, `student`, `parent`), single-use sha256 tokens.
2. `people.ts`: `teachers`, `teacher_subjects`, `students`, `parents`, `parent_student_links` (verified boolean link).
3. `taxonomy.ts`: `academic_classes`, `academic_boards`, `academic_subjects`.
4. `cohorts.ts`: `batches` (FK to subject, class, optional board, teacher), `enrollments` (unique `student_id, batch_id`, `monthly_fee_paise`).
5. `attendance.ts`: `attendance` (unique `student_id, batch_id, date`).
6. `academic.ts`: `attendance_corrections`, `timetable_events`, `academic_posts` (notice/material/homework text only), `assessments`, `assessment_marks`, `academic_remarks`.
   - **Missing tables/columns**: file upload metadata / object storage reference columns for study materials and homework; homework student submissions table; online classroom sessions table; student ID card records table; certificate issuance table; payment proof attachment column.
7. `finance.ts`: `fee_obligations`, `fee_adjustments`, `payment_submissions`, `fee_payments`, `fee_allocations`, `fee_receipts` (with PostgreSQL immutability triggers in migration `0008`).
8. `admissions.ts`: `registrations`, `account_invitations`.
9. `audit.ts`: `audit_logs` (PostgreSQL trigger prevents update/delete via migration `0002`).
10. `cms.ts` and `config.ts`: `cms_documents`, `cms_revisions`, `cms_pages`, `cms_media_assets` (stores `data_base64` inside DB up to 2 MB), `enquiries`, `number_sequences`, `settings`.

### Complete Backend API Endpoint Map

| Endpoint | Methods | Auth / Role Guard | Source of Truth / Issues |
|---|---|---|---|
| `/api/auth/login` | `POST` | Public (`sameOrigin`, `isServerAuthMode()`, rate limited) | `sessions` + `users`; fails closed on unverified phone/collision |
| `/api/auth/logout` | `POST` | Session cookie (`sameOrigin`, `isServerAuthMode()`) | Deletes row in `sessions` |
| `/api/auth/me` | `GET` | Session cookie (`isServerAuthMode()`) | `profile.ts`: loads `profile`, `children` (`is_verified=true`), ignores query params |
| `/api/auth/register` | `POST` | Public (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Inserts `registrations`; fails with `404` if `NEXT_PUBLIC_AUTH_MODE !== "server"` |
| `/api/auth/change-password` | `POST` | Session cookie (`sameOrigin`, `isServerAuthMode()`) | Updates password, revokes all `sessions` & tokens |
| `/api/auth/credential` | `POST` | Token (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Single-use activation/recovery redemption; same env-mode bug |
| `/api/public/academics` | `GET` | Public (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Lists active classes/boards; same env-mode bug |
| `/api/admin/registrations` | `GET` | `academy-admin` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Lists registrations + `parentAccounts` |
| `/api/admin/registrations/[id]/approve` | `POST` | `academy-admin` (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Atomic admission number, student user/profile, parent reuse/create + link + activation token |
| `/api/admin/registrations/[id]/reject` | `POST` | `academy-admin` (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Enforces min 5 char reason |
| `/api/admin/teachers` | `POST` | `academy-admin` (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Creates inactive teacher + activation token |
| `/api/admin/accounts` | `GET` | `academy-admin` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Lists up to 500 users for credential handoff |
| `/api/admin/recovery` | `POST` | `academy-admin` + password reauth (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Issues 30-min recovery or 24-hr activation code |
| `/api/admin/developers` | `POST` | `academy-admin` (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Provisions `developer` CMS account |
| `/api/admin/setup` | `GET, POST, PATCH` | `academy-admin` (`sameOrigin`, `NEXT_PUBLIC_AUTH_MODE==="server"`) | Optimistic version checks (`updated_at`) for classes, boards, subjects, teacherSubjects, batches, students, enrollments |
| `/api/admin/audit-logs` | `GET` | `academy-admin` only (`requireCmsUser(true)`) | Consumed ONLY by `CmsAccountTab`, not main dashboard |
| `/api/admin/account` | `GET, PATCH` | `academy-admin` or `developer` (`requireCmsUser()`) | Updates admin/developer display name & email |
| `/api/admin/enquiries` | `GET, PATCH, DELETE` | `academy-admin` only (`requireCmsUser(true)`) | Used by CMS Enquiries tab |
| `/api/assignments` | `GET` | `teacher`, `student`, `parent` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Returns role-scoped batches/enrollments; no guardian contacts or fees exposed to teachers |
| `/api/attendance` | `GET` | `student`, `parent` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Cursor-paginated attendance + `calculateAttendanceStats`; rejects unlinked studentId `403` |
| `/api/academic` | `GET, POST, PATCH` | Session (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Attendance mark/correct, timetable create/cancel, text posts (`notice`/`material`/`homework`), remarks, assessment create/mark/publish |
| `/api/fees` | `GET, POST, PATCH` | `academy-admin`, `student`, `parent` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Idempotent fee ledger ops (`requestKey`), cash/UPI review |
| `/api/fees/payee` | `PUT` | `academy-admin` + password reauth (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Updates `central_fee_payee` setting |
| `/api/fees/qr` | `GET` | `academy-admin`, `student`, `parent` (`NEXT_PUBLIC_AUTH_MODE==="server"`) | Generates UPI QR SVG from server obligation balance |
| `/api/cms`, `/api/cms/pages`, `/api/cms/media` | `GET, POST, PATCH, DELETE` | `academy-admin` or `developer` (`requireCmsUser()`) | Manages CMS docs, pages, and media |
| `/api/media/[id]` | `GET` | Public | Serves CMS binary images from `cms_media_assets` |
| `/api/enquiries` | `POST` | Public (`sameOrigin`, DB enabled, IP limit 8/15m) | Writes public admissions enquiry |
| `/api/health` | `GET` | Public (`isServerAuthMode()`) | Checks DB `SELECT 1` |

---

## 4. Feature-Wise Integration Matrix

| Domain Workflow | Create / Mutate Source | Canonical DB Sync | Propagation to Dependent Portals | Gaps / Breakage |
|---|---|---|---|---|
| Registration & Approval | `/register` -> `POST /api/auth/register` -> `POST /api/admin/registrations/[id]/approve` | Yes (Server), `localStorage` (Demo) | Student login active; parent created/linked; `RegistrationsModule` shows one-time token | In Server Mode UI returns `null` if `NEXT_PUBLIC_AUTH_MODE !== "server"`; Demo auto-suggests student by grade only (`RegistrationApprovalsModule.tsx:89`) |
| Academic Setup & Enrollment | `ServerSetup.tsx` -> `/api/admin/setup` | Yes (Server), `localStorage` (Demo) | Batches & enrollments reflect in `/api/assignments`, `/api/attendance`, `/api/academic`, `/api/fees` | `BatchesModule.tsx` orphaned in Demo Mode; `DirectoryModule.tsx` drops unpaid obligations with hardcoded `"2026-10"` |
| Study Materials Lifecycle | `ServerAcademic.tsx` -> `POST /api/academic` | **Text only** (no files, drafts, edit, delete) | Teacher sees posts in selected batch; student/parent sees only enrolled batch posts (`readAcademic:28-34`) | **Zero file uploads/downloads in Server Mode**; Teacher 4 vs Student 0 visibility bug across Demo & Server; missing draft/publish & teacher edit ownership guard (`canManageMaterial`) |
| Homework & Submissions | `ServerAcademic.tsx` (`kind="homework"`) | Post only (`academic_posts`) | Visible in student/parent posts list | No student submission upload, no teacher submission review, no parent tracking |
| Attendance Marking & Viewing | `ServerAcademic.tsx` (teacher) | `attendance` + `attendance_corrections` | Student/parent see via `ServerAttendance.tsx` (`/api/attendance`) | Admin has NO attendance view in Server Mode; Demo KPI (`DashboardShell:587`) contradicts `AttendanceModule:216` formula |
| Timetable | `ServerAcademic.tsx` | `timetable_events` | Teacher/Admin schedule -> Student/Parent see batch events | `ServerAcademic` lacks edit/list across batches and shows UTC-unformatted `toLocaleString()` only; Demo lacks handler teacher ownership check |
| Assessments, Marks & Certificates | `ServerAcademic.tsx` (`assessment`, `mark`, `publishAssessment`) | `assessments` + `assessment_marks` | Draft hidden; published visible to student & verified parent | Online tests + certificates missing in Server Mode; Demo `MOCK_EXAMS` leaks answer key (`mockExamData.ts:37`) and lets Parent submit exam (`AssessmentsModule:2143`) |
| Fees, UPI & Receipts | `ServerFeeAdmin.tsx` / `ServerFeePayer.tsx` -> `/api/fees` | `fee_*` ledger tables | Obligations/UPI/cash/adjustments/receipts sync across Admin, Student, Parent | No proof upload & no printable receipt modal in Server Mode; Demo stores base64 proofs/QRs in `localStorage` & falls back to `students[0]` |
| Digital Student ID | None in Server Mode | None in Server Mode | Demo `IdCardManagementModule` -> Student/Parent `DigitalIdCard` | Completely absent in Server Mode; Demo stores unbounded base64 photos in `localStorage`, defaults missing record to `"approved"` (`DigitalIdCard:33`), Parent print button skips check (`DashboardShell:3579`) |
| Online Classroom | None in Server Mode | None in Server Mode | Demo `ClassroomModule` | Completely absent in Server Mode |
| Notices | `ServerAcademic.tsx` (`kind="notice"`) | `academic_posts` | Admin audience filter -> Teacher/Student/Parent | Mixed into Study Materials tab (`ServerDashboardShell:114`); Demo `NoticesModule:103` hardcodes `"Azhar Sir (Faculty)"` |
| Audit Logs | Server DB triggers + tx inserts | `audit_logs` (immutable) | Admin can view inside CMS Account tab (`/cms`), NOT in main `/dashboard` | Demo stores logs in `localStorage` with a Reset button (`AuditLogsModule.tsx:40`), blank clear button (`440`) |

---

## 5. Confirmed Bugs

### MAT-001 (P0 Blocker)
- **Portal**: Teacher, Student, Parent, Admin
- **Feature**: Study Materials File Upload, Storage, Draft/Publish, Edit/Delete, and Secure Download (Server Mode)
- **Exact File & Line Reference**: `src/components/dashboard/ServerAcademic.tsx:129-140`, `src/app/api/academic/route.ts:28-58`, `src/lib/academic/posts.ts:10-31`, `src/lib/academic/read.ts:28-34`, `src/db/schema/academic.ts:36-50`
- **Evidence**:
  - `ServerAcademic.tsx:140` prints `"File attachments are unavailable until private storage is configured."`
  - `academic_posts` schema (`src/db/schema/academic.ts:36-50`) has only text `title` and `body`, with no `file_name`, `mime_type`, `file_size_bytes`, `storage_key`, `status` (draft/published), `resource_type`, `description`, or `deleted_at`.
  - `posts.ts:10-31` hard-inserts immediately as published (`published_at: defaultNow()`) with no draft option, no file upload handler, no edit/unpublish/delete, and `api/academic/route.ts` rejects non-JSON payloads via `readJsonBounded(request, 12000)`.
- **Root Cause**: Phase 4 academic backend implemented only plain-text `academic_posts` and deferred private file storage, leaving uploaded study material binary storage and lifecycle completely unimplemented in Server Mode.
- **Recommended Correction**: Add additive migration extending `academic_posts` with metadata (`status`, `resource_type`, `description`, `file_name`, `mime_type`, `file_size_bytes`, `storage_key`, `updated_at`, `deleted_at`) plus `homework_submissions`; store uploaded private files in private local/cloud object storage outside `public/` (no raw bytes/base64 in DB); implement `/api/academic/materials` multipart upload/edit/publish/unpublish/delete and `/api/academic/materials/[id]/download` with HMAC-signed short-lived user-bound tokens, batch/enrollment/parent-link authorization, and graceful missing-file handling.
- **Verification Procedure**: Upload PDF/PNG as Teacher in Server Mode -> verify DB row contains `storage_key` & metadata (no base64) and file exists outside `public/` -> save as draft & confirm Student/Parent get 0 items & 403/404 download -> publish -> verify Admin, enrolled Student, and linked Parent see item & download succeeds via time-limited signed URL -> verify unrelated Student/Teacher/unlinked Parent get 403 -> delete physical object & verify graceful 404 error notice.

### MAT-002 (P0 Blocker)
- **Portal**: Teacher, Student, Parent
- **Feature**: Study Materials Visibility Mismatch ("Teacher displays 4 published resources while Student displays 0 resources")
- **Exact File & Line Reference**: `src/lib/studyMaterialStorage.ts:484-550`, `src/components/dashboard/StudyMaterialsModule.tsx:134-193, 443-463`, `src/components/dashboard/DashboardShell.tsx:580-642, 1650`, `src/data/dashboardModulesData.ts:590-744, 795-848`, `src/lib/academic/read.ts:28-34`, `scripts/db-seed.ts:161-289`
- **Evidence**:
  - Demo Mode: `DashboardShell.tsx:580-594` and `isMaterialVisibleToRole` (`studyMaterialStorage.ts:493-504`) allow teachers to see every material matching `teacherId` or `assignedSubjects` across all classes/batches (`3` seeded Azhar items + `1` uploaded = `4 Published Resources` at `DashboardShell.tsx:1650`). However, student visibility (`studyMaterialStorage.ts:515-548`) requires strict string equality on `classGrade` and `batchName`. Meanwhile `SAMPLE_BATCHES` (`dashboardModulesData.ts:797-808`) binds `"Batch Alpha (Class IX-X)"` solely to `classGrade: "Class X"`, causing Class IX student `std-105` (enrolled in `Batch Alpha (Class IX-X)`) to fail line 517 (`"class x" !== "class ix"` -> 0 resources), and `openUploadModal` (`StudyMaterialsModule.tsx:450-462`) defaults uploads to `"Class X"`, while inactive/paused enrollments or missing `currentStudentId` (`StudyMaterialsModule.tsx:137` defaults to `undefined`) yield 0 items.
  - Server Mode: `scripts/db-seed.ts:161-289` seeds demo accounts without batches or enrollments (`ids = []` in `readAcademic`), and `read.ts:34` drops `kind === "material"` whenever `batchId === null` -> Student sees 0 posts while Teacher authoring posts on any batch sees them if assigned.
- **Root Cause**: Asymmetric scoping rules between teacher material counting (ignoring class/batch) and rigid student exact-string matching without supporting multi-grade batch aliases (`Class IX-X`) or handling demo/server seed enrollment completeness cleanly.
- **Recommended Correction**: In Server Mode, enforce canonical DB-backed batch + active-enrollment (`batches.id` + `enrollments.status = 'active'`) visibility and allow subject/class-wide materials if explicitly associated with the batch/program, plus ensure admin/seed scripts populate realistic batches & enrollments cleanly in local/test DB seeds. In Demo Mode, normalize multi-grade batch eligibility (`isBatchMatchingClass` / grade token aware matching when batch spans IX-X) while strictly enforcing active enrollment, subject match, and `status === "published"`.
- **Verification Procedure**: Test Demo & Server portals with Teacher (`Azhar Sir`), Class X Student (`Taha`), Class IX Student (`Rohan`), Commerce Student (`Fatima`), Unenrolled Student, and Parent (2 children); confirm Teacher published count matches eligible enrolled Student/Parent portals and drafts stay hidden.

### MODE-001 (P0 Blocker)
- **Portal**: All Portals (Server Mode Production Builds)
- **Feature**: API Route & Registration UI Environment Mode Gate
- **Exact File & Line Reference**: `src/lib/auth/mode.ts:1-3`, `src/components/dashboard/DashboardShell.tsx:220, 284`, `src/components/dashboard/RegistrationsModule.tsx:55, 191`, `src/app/api/academic/route.ts:15`, `src/app/api/assignments/route.ts:15`, `src/app/api/attendance/route.ts:15`, `src/app/api/fees/route.ts:9`, `src/app/api/fees/payee/route.ts:10`, `src/app/api/fees/qr/route.ts:10`, `src/app/api/admin/setup/route.ts:9`, `src/app/api/admin/registrations/route.ts:10`, `src/app/api/admin/registrations/[id]/approve/route.ts:12`, `src/app/api/admin/registrations/[id]/reject/route.ts:12`, `src/app/api/admin/teachers/route.ts:8`, `src/app/api/admin/accounts/route.ts:7`, `src/app/api/admin/recovery/route.ts:8`, `src/app/api/admin/developers/route.ts:10`, `src/app/api/auth/register/route.ts:6`, `src/app/api/auth/credential/route.ts:7`, `src/app/api/public/academics/route.ts:9`
- **Evidence**: `isServerAuthMode()` checks `NEXT_PUBLIC_AUTH_MODE === "server" || NODE_ENV === "production"`, and `DashboardShell`, `AuthProvider`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/change-password`, `/api/cms/*`, and `/api/health` all use `isServerAuthMode()`. In contrast, those 17 API routes check `process.env.NEXT_PUBLIC_AUTH_MODE !== "server"` (returning `404`), and `RegistrationsModule.tsx:55,191` checks `process.env.NEXT_PUBLIC_AUTH_MODE === "server"` (rendering `null`).
- **Root Cause**: Direct inline checks against `process.env.NEXT_PUBLIC_AUTH_MODE` were left in place instead of reusing `isServerAuthMode()`.
- **Recommended Correction**: Import and call `isServerAuthMode()` in all 17 API routes and `RegistrationsModule.tsx`.
- **Verification Procedure**: Build and run Next.js in production (`NODE_ENV=production` even without explicit `NEXT_PUBLIC_AUTH_MODE=server`) and verify `/api/public/academics`, `/api/academic`, `/api/fees`, `/api/admin/setup`, and `RegistrationsModule` operate cleanly instead of returning `404` / `null`.

### SEC-001 (P0 Blocker)
- **Portal**: Teacher, Admin (Demo Mode)
- **Feature**: Cross-Teacher Study Material Edit / Publish / Delete Authorization Bypass
- **Exact File & Line Reference**: `src/lib/studyMaterialStorage.ts:556-572`, `src/components/dashboard/StudyMaterialsModule.tsx:1263-1268`
- **Evidence**: `canManageMaterial` grants edit/publish/unpublish/delete permissions if `teacherAssignedSubjects.some((assigned) => subjectsMatch(material.subject || "", assigned))` even when `material.teacherId !== currentTeacherId`.
- **Root Cause**: Subject-level fallback check inside management authorization helper.
- **Recommended Correction**: Restrict teacher management in `canManageMaterial` strictly to `material.teacherId === currentTeacherId` (only `academy-admin` manages all teachers' materials), and enforce identical creator/assigned-batch ownership in server-side study material endpoints.
- **Verification Procedure**: Sign in as Teacher B in the same subject as Teacher A; assert Teacher B cannot edit, unpublish, or delete Teacher A's materials in UI and receives `403` on API mutation.

### SEC-002 (P0 Blocker)
- **Portal**: Student (Demo Mode)
- **Feature**: Fee Ledger Cross-Student Fallback Data Leak
- **Exact File & Line Reference**: `src/components/dashboard/FeesModule.tsx:193-196`
- **Evidence**: When `role === "student"`, `effectiveStudent` uses `students.find((s) => s.id === studentId) || students[0]`. Unlike `role === "parent"` (which returns `null`), any missing or unmatched `studentId` exposes `students[0]` (Taha Rahman)'s obligations, payment submissions, and receipts.
- **Root Cause**: Unsafe fallback to `students[0]` carried over from initial scaffolding.
- **Recommended Correction**: Return `null` when `studentId` does not match an existing student profile, and render an unlinked-account notice matching `role === "parent"`.
- **Verification Procedure**: Mount `FeesModule` with `role="student"` and missing/unknown `studentId`; verify `students[0]` fee records are never shown.

### SEC-003 (P0 Blocker)
- **Portal**: Student, Parent (Demo Mode)
- **Feature**: Online Mock Exam Answer Key Exposure, Cross-Student Result Overwrite, and Parent Exam Submission
- **Exact File & Line Reference**: `src/data/mockExamData.ts:37-40`, `src/components/dashboard/AssessmentsModule.tsx:917-961, 963-1010, 2143-2153, 2356-2367`
- **Evidence**:
  - `AssessmentsModule.tsx:917-961` evaluates MCQ exams in browser using `MockExam.questions[].correctOptionIndex` and `explanation` persisted in `localStorage` (`aroush_demo_mock_exams_v1`).
  - Line `971` runs `setExamResults((prev) => [result, ...prev.filter((r) => r.examId !== selectedExam.id)])`, wiping other students' results for that exam in shared demo storage.
  - Lines `2143-2153` & `2356-2367` expose `"Take Exam"` / `"Preview Exam Engine"` actions to `role === "parent"`, and `handleFinalSubmit` (`lines 977-1009`) records a student exam submission under `targetStudent.id` with `actorRole: "student"`.
- **Root Cause**: Missing role gate for exam taking vs read-only parent review, missing student key in results filter, and client-side answer storage.
- **Recommended Correction**: Block `role === "parent"` from launching/submitting online exams (`Take Exam` button hidden/disabled cleanly with read-only notice); key `EXAM_RESULTS` filter by `(r.examId !== selectedExam.id || r.studentId !== result.studentId)`; in `Server Mode`, strip answer keys cleanly and only permit authorized server-scored submission if/when server online assessments are enabled (keep unavailable message accurate).
- **Verification Procedure**: Log in as Parent in Demo Mode and verify `"Take Exam"` is unavailable; submit exam as Student A then Student B and confirm Student A's `EXAM_RESULTS` entry is preserved.

### SEC-004 (P0 Blocker)
- **Portal**: Parent, Student (Demo Mode)
- **Feature**: Digital ID Card Unapproved Render & Unguarded Print
- **Exact File & Line Reference**: `src/components/dashboard/DigitalIdCard.tsx:33`, `src/components/dashboard/DashboardShell.tsx:485-495, 3579`
- **Evidence**: `DigitalIdCard.tsx:33` sets `const cardStatus = cardRecord?.status || "approved";` so any student without an ID card record renders as officially approved. `DashboardShell.tsx:3579` renders `"Print Student ID"` calling `openIdCardModal(parentStudent, true)` without checking `wardCardRecord?.status === "approved"`, bypassing the approval gate at line `4002`.
- **Root Cause**: Unsafe default `"approved"` on `DigitalIdCard` and missing status check in header print button.
- **Recommended Correction**: Default `cardStatus` to `cardRecord?.status || "draft"` in `DigitalIdCard.tsx`; enforce `idCardRecord?.status === "approved"` inside `openIdCardModal` / hide or disable Print Student ID for unapproved student/parent cards.
- **Verification Procedure**: Switch to Student/Parent whose card is `pending` or `draft` (`std-102`, `std-103`); confirm header print is blocked/hidden and `DigitalIdCard` does not render `"approved"`.

### INT-001 (P1 High)
- **Portal**: All Portals (Server Mode)
- **Feature**: Homework Assignments Lack Student Submissions & Teacher Review
- **Exact File & Line Reference**: `src/db/schema/academic.ts:36-50`, `src/components/dashboard/ServerAcademic.tsx:129-140`, `src/lib/academic/posts.ts:10-31`
- **Evidence**: Teachers can create `kind: "homework"` posts with `dueOn`, but students/parents only see a read-only text post and have no database table, API action, file/text upload, or status workflow to submit homework for review.
- **Root Cause**: Only `academic_posts` was created in migration `0009`.
- **Recommended Correction**: Add `homework_submissions` table (`homework_id`, `student_id`, text answer + optional private `storage_key`/`file_name`, `status` `'submitted' | 'reviewed'`, `feedback`, timestamps, unique `(homework_id, student_id)`) and wire Teacher review + Student submission + Parent read-only visibility inside `ServerAcademic` and `/api/academic`.
- **Verification Procedure**: Teacher publishes homework -> Student submits response/file -> Parent sees submitted status -> Teacher reviews with feedback -> Student & Parent see reviewed status and feedback across reloads.

### INT-002 (P1 High)
- **Portal**: Admin, Teacher, Student, Parent (Server Mode)
- **Feature**: Combined Posts Tab & Missing Admin Attendance / Assessment / Overview Views in `ServerDashboardShell`
- **Exact File & Line Reference**: `src/components/dashboard/ServerDashboardShell.tsx:101-132`, `src/components/dashboard/ServerAcademic.tsx:97-115, 129-151`, `src/lib/academic/read.ts:18-49`
- **Evidence**:
  - `ServerDashboardShell.tsx:114` routes `"Study Materials"`, `"Notices & Circulars"`, and `"Notices"` identically to `<ServerAcademic view="posts" />`.
  - `"Attendance Tracking"`, `"Examinations"` (Admin), `"Overview"`, `"Online Classroom"`, `"Digital Student IDs"`, `"Audit Logs"` fall through to the generic fallback card `"This module is currently unavailable for your account"` (`lines 118-131`), even though PostgreSQL already holds `attendance`, `assessments`, `assessment_marks`, `audit_logs`, and `timetable_events`.
  - `ServerAcademic.tsx:97` gates `view === "attendance"` strictly to `role === "teacher"`, leaving Admin without read-only attendance oversight even though `readAcademic` queries `batches` for `academy-admin`.
- **Root Cause**: Minimal placeholder routing in `ServerDashboardShell.tsx` and combined `view="posts"` in `ServerAcademic.tsx`.
- **Recommended Correction**: Split `view="posts"` into clean dedicated views (`materials` / `homework` / `notices`), expose Admin read-only Attendance Oversight (`GET /api/academic` attendance ledger for selected batch/date) + Assessments & Marks overview + Dashboard Audit Logs viewer (`/api/admin/audit-logs`) + live role Overview summaries in `ServerDashboardShell`, while explicitly documenting any truly unbacked features (Online Classroom video rooms without provider).
- **Verification Procedure**: Log in as each of the 4 roles in Server Mode; verify `"Study Materials"` shows file-backed study materials/homework, `"Notices"` shows notices, Admin sees Attendance & Examinations & Audit Logs, and all counts reflect real DB state.

### INT-003 (P1 High)
- **Portal**: Teacher, Student, Admin (Demo Mode)
- **Feature**: Contradictory Attendance Rate Formula & Unvalidated Attendance Marking
- **Exact File & Line Reference**: `src/lib/attendanceCalculations.ts:89-99`, `src/components/dashboard/DashboardShell.tsx:566-591`, `src/components/dashboard/AttendanceModule.tsx:116-182, 187, 214-240, 1179-1255`
- **Evidence**:
  - `attendanceCalculations.ts:89-98` and `DashboardShell.tsx:587-589` count `present` + `late` as attended and exclude `excused`. `AttendanceModule.tsx:214-217` counts `present + excused` as attended and excludes `late`!
  - `AttendanceModule.tsx:219-240` lets a teacher mark attendance for any student in `students` regardless of active enrollment in `markSubject`, falling back to hardcoded `"Batch Alpha (Class IX-X)"` / `"Batch Higher Secondary (Class XI-XII)"`.
  - `AttendanceModule.tsx:98, 151, 1179-1255` restricts `editStatus` in the edit modal to `"present" | "absent"`, silently converting `"late"` / `"excused"` records.
- **Root Cause**: Duplicated attendance rate calculation and permissive form initialization/editing.
- **Recommended Correction**: Reuse canonical `calculateAttendanceStats` from `src/lib/attendanceCalculations.ts` inside `DashboardShell.tsx` and `AttendanceModule.tsx`; restrict markable students in `handleMarkAttendance` to actively enrolled students in the teacher's selected subject/batch; preserve all 4 statuses (`present`, `absent`, `late`, `excused`) in edit modal.
- **Verification Procedure**: Run `test:attendance` plus verify Teacher marking/editing `"late"` and `"excused"` preserves status and yields identical percentages across `DashboardShell` Overview and `AttendanceModule`.

### INT-004 (P1 High)
- **Portal**: Parent, Student (Demo Mode)
- **Feature**: Missing Parent Sibling Switcher & Hardcoded Ward/Guardian Identity Strings
- **Exact File & Line Reference**: `src/components/dashboard/DashboardShell.tsx:674-690, 899-909, 1767-1783, 1693-1700, 3556-3567`, `src/components/dashboard/AttendanceModule.tsx:380`
- **Evidence**:
  - `DemoDashboardShell` lacks a sibling selector even when `user?.linkedStudentIds` contains multiple students (`DashboardShell.tsx:680` picks only the first match).
  - Hardcoded `"Ward: Taha Rahman (AA-2026-101)"` (`899-909`), `"Mrs. Amina Rahman"` (`3556`), `"AA-2026-101"` (`3567`), `"Taha Rahman (AA-2026-101)"` (`AttendanceModule.tsx:380`), Student KPI `"96.0%"` (`1696`), Parent KPI `"₹2,900 Paid"` / `"₹0 Outstanding"` / `"96.5%"` (`1767-1783`), and static Admin `ROLE_METRICS["academy-admin"]` (`97-127`) ignore dynamic store data.
- **Root Cause**: Early prototype markup was never connected to dynamic user/student/payment/attendance selectors in Demo Mode.
- **Recommended Correction**: Add a working sibling switcher in `DemoDashboardShell` when `linkedChildren.length > 1` (plus selectable demo siblings in guest mode), replace hardcoded guardian/student/ID strings with dynamic fields (`user?.name`, `parentStudent.name`, `parentStudent.id`, dynamic attendance % & fee balance), and derive Admin KPIs dynamically from `students`, `obligations`, `payments`, and `adjustments`.
- **Verification Procedure**: Switch linked student/sibling in Parent Demo view; verify header, attendance rate, fee balance, and study materials all reflect the selected sibling without stale hardcoded names or numbers.

### INT-005 (P1 High)
- **Portal**: Teacher, Admin (Demo Mode)
- **Feature**: Hardcoded Teacher Identity in `NoticesModule`, Stale Student/Subject Defaults & Authoring Ownership in `AssessmentsModule` & `TimetableModule`
- **Exact File & Line Reference**: `src/components/dashboard/NoticesModule.tsx:103`, `src/components/dashboard/AssessmentsModule.tsx:105, 260, 301, 464, 852, 1872, 2254`, `src/components/dashboard/TimetableModule.tsx:186-195, 353`
- **Evidence**:
  - `NoticesModule.tsx:103` hardcodes `author: role === "teacher" ? "Azhar Sir (Faculty)" : "Academy Administration"`.
  - `AssessmentsModule.tsx:105, 1960` defaults `inspectedStudentId` to `"std-101"` even for teachers who do not teach `std-101`; line `2254` hardcodes faculty evaluator names; line `301` hardcodes `todayStr = "2026-10-15"`; line `852` does not verify student enrollment before recording marks; line `260` allows same-subject viewing across teachers.
  - `TimetableModule.tsx:195, 353` do not check `slot.teacherId === currentTeacherId` inside handlers.
- **Root Cause**: Prototype shortcuts that bypassed dynamic faculty prop passing and handler-level authorization checks.
- **Recommended Correction**: Pass `currentTeacherName`/`currentTeacherId` into `NoticesModule`; validate enrollment and ownership inside `AssessmentsModule` and `TimetableModule` handlers; derive subjects from `ACADEMIC_SUBJECTS` and dates dynamically instead of hardcoded `2026-10-15` or static evaluator switch.
- **Verification Procedure**: Publish notice as Dr. Tariq Alvi and confirm author reads `"Dr. Tariq Alvi"`; verify teachers cannot edit another teacher's timetable/assessment or save marks for unenrolled students.

### DATA-001 (P2 Medium)
- **Portal**: Admin, Student, Parent (Demo Mode)
- **Feature**: Base64 Images Stored in `localStorage` / `sessionStorage` (`FeesModule` & `IdCardManagementModule`) and ID Prefix Assumptions
- **Exact File & Line Reference**: `src/components/dashboard/FeesModule.tsx:734-742, 2951-2955`, `src/components/dashboard/IdCardManagementModule.tsx:323-339`, `src/components/dashboard/DigitalIdCard.tsx:35`, `src/components/dashboard/FeeReceiptModal.tsx:42`, `src/components/dashboard/ExamCertificateModal.tsx:166`, `src/components/dashboard/DirectoryModule.tsx:387, 2144`
- **Evidence**: `FeesModule` writes 2 MB base64 strings (UPI proof screenshots and QR codes) directly into `localStorage`/`sessionStorage`; `IdCardManagementModule` converts photos with `readAsDataURL` without any size cap; 4 components hardcode ``AA-2026-${id.replace("std-", "")}`` which produces malformed IDs for UUID/custom student IDs.
- **Root Cause**: Unbounded base64 serialization in synchronous Web Storage and brittle string formatting.
- **Recommended Correction**: Enforce size limits (<= 2 MB) on ID card photos and store binary previews in IndexedDB/object URLs rather than bloating `localStorage`; extract a shared `formatStudentDisplayId(student)` helper. Also update Server Fee Receipt list (`ServerFeePayer.tsx:59` / `ServerFeeAdmin.tsx:70`) to render clean printable receipt details from the verified DB receipt record.
- **Verification Procedure**: Upload photo > 2 MB -> validation rejects; upload valid photo -> `localStorage` JSON payload contains lightweight metadata/ref instead of multi-MB base64 data URI.

### DATA-002 (P2 Medium)
- **Portal**: Admin (Demo Mode & Setup / Registration)
- **Feature**: Unmounted Duplicate `BatchesModule`, Collision-Prone Setup IDs, Permissive Grade Auto-Link & Empty Rejection Reason
- **Exact File & Line Reference**: `src/components/dashboard/BatchesModule.tsx:1-341`, `src/components/dashboard/AcademicSetupModule.tsx:134, 192, 255, 329`, `src/components/dashboard/RegistrationApprovalsModule.tsx:89, 827-835`, `src/components/dashboard/DirectoryModule.tsx:529-598`
- **Evidence**:
  - `BatchesModule.tsx` is never imported in `DashboardShell.tsx`, has hardcoded 4 subjects (`lines 250-253`), and initializes `enrolledCount: 1`.
  - `AcademicSetupModule` deterministic IDs lack collision checks; `DirectoryModule` hardcodes `"2026-10"` obligation billing period and status-toggles enrollments cleanly without updating `DashboardShell:641` KPI filter.
  - `RegistrationApprovalsModule.tsx:89` auto-suggests unrelated same-grade students (`s.classGrade === req.classGrade`) and allows empty `rejectionReason` submission at `lines 827-835`.
- **Recommended Correction**: Require non-empty rejection reason in `RegistrationApprovalsModule` and remove grade-only guess matching (require name or explicit empty selection); add uniqueness checks in `AcademicSetupModule`; filter `studentEnrollments` by active status consistently; wire or remove dead `BatchesModule` (`ponytail` rule: deletion over duplication once verified unused by tests).
- **Verification Procedure**: Attempt blank rejection -> disabled/blocked; approve unrelated registration -> select defaults empty rather than wrong student; run `test:cross-portal` and `test:fees`.

### UX-001 (P3 Low)
- **Portal**: All Portals
- **Feature**: Blank Close/Clear Buttons, Raw LaTeX String, Duplicate Banner, Modal Keyboard/Escape Traps
- **Exact File & Line Reference**: `src/components/dashboard/DashboardShell.tsx:4475-4485`, `src/components/dashboard/AuditLogsModule.tsx:68, 423-442`, `src/components/dashboard/StudyMaterialsModule.tsx:1804-1806`, `src/components/dashboard/AttendanceModule.tsx:303-335, 442, 514-528`, `src/components/dashboard/IdCardManagementModule.tsx`
- **Evidence**:
  - Three buttons have empty inner content due to removed glyphs (`DashboardShell.tsx:4484`, `AuditLogsModule.tsx:440`, `StudyMaterialsModule.tsx:1805`) and lack visible `X` / `&times;` icons or `aria-label`.
  - `AttendanceModule.tsx:442` renders raw `"Target: $\ge$ 80%"` literally instead of `>= 80%`. Lines `303-335` and `514-528` render `actionSuccessNotice` twice.
  - `IdCardManagementModule.tsx` modals lack Escape handlers; `StudyMaterialsModule.tsx` uses `window.alert`/`window.confirm`; `AuditLogsModule.tsx:68` silently passes unparseable dates and does not clamp `currentPage` on shrink.
- **Root Cause**: Leftover UI edits and stripped emoji placeholders.
- **Recommended Correction**: Restore accessible Lucide `X` icons and `aria-label` on all icon buttons, replace raw LaTeX text, deduplicate banner, replace `window.alert`/`confirm` with inline state/dialog where safe, and add Escape handlers + page clamping.
- **Verification Procedure**: Run `eslint`, `typecheck`, keyboard Escape checks, and mobile (390px) + desktop (1440px) Playwright visual/a11y checks.

---

## 6. Potential Bugs Requiring Runtime Verification

1. **POT-001 (`P1 High`) - Server Mode Hosted Database State (`scripts/db-ping.ts` / `.env.local`)**: `npm run db:ping` inside both sandboxed and unsandboxed runs exited `1` printing `[object Object]` (`.env.local` has `NEXT_PUBLIC_AUTH_MODE=demo`, `DATABASE_URL` populated, `TEST_DATABASE_URL` empty). Whether remote DB connectivity requires local network config or Neon wake-up was not confirmed; local Windows PostgreSQL 18 (`C:\Program Files\PostgreSQL\18`) IS present and can host an isolated disposable loopback cluster for runtime verification.
2. **POT-002 (`P1 High`) - Cross-Tab Broadcast & `sessionStorage` Precedence (`src/lib/demoStorage.ts:80-107, 301-326`)**: In Demo Mode, `getDemoStorage` checks in-memory `memoryCache` first, then tab-isolated `sessionStorage`, then `localStorage`. If two tabs already mounted `sessionStorage` before a background change, re-focusing without receiving the live `BroadcastChannel` message can serve stale `sessionStorage` values instead of newer `localStorage` edits. Needs browser multi-tab E2E test.
3. **POT-003 (`P2 Medium`) - Server Mode Date/Time Formatting (`ServerAcademic.tsx:119`)**: Timetable timestamps call `new Date(event.startsAt).toLocaleString()` without specifying `timeZone: "Asia/Kolkata"`, which can diverge from `kolkataToday()` in non-IST client browsers or SSR hydration mismatches.
4. **POT-004 (`P2 Medium`) - Production Build Image Loading & Security Headers (`next.config.ts:14-36`)**: CSP allows `img-src 'self' https://images.unsplash.com https: data: blob:`; private material image previews/downloads under `/api/academic/materials/[id]/download` need `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Disposition: attachment` or validated `inline` headers verified at runtime.

---

## 7. Security Findings

1. **SEC-001 (P0)** - Cross-teacher material modification allowed via `subjectsMatch` in `canManageMaterial` (`src/lib/studyMaterialStorage.ts:565-569`).
2. **SEC-002 (P0)** - Student fee fallback leaks `students[0]` in `FeesModule.tsx:195`.
3. **SEC-003 (P0)** - MCQ exam answer key (`correctOptionIndex`) shipped to browser and Parent role allowed to submit Student mock exams (`src/data/mockExamData.ts:37`, `src/components/dashboard/AssessmentsModule.tsx:917-1010, 2143, 2356`).
4. **SEC-004 (P0)** - Unissued ID cards default to `"approved"` and Parent print button skips approval check (`DigitalIdCard.tsx:33`, `DashboardShell.tsx:3579`).
5. **SEC-005 (P1)** - Demo Mode stores unhashed passwords in `aroush_demo_registration_requests_v1` (`demoAuthAdapter.ts:25, 478`) and trusts `aroush_demo_auth_user` in `localStorage`; acceptable ONLY when strictly confined to Demo Mode (`!isServerAuthMode()`), never Server Mode (`AuthContext.tsx:59`, `proxy.ts:4-21`). Ensure `isServerAuthMode()` prevents any fallback into demo storage across all API routes (`MODE-001`).
6. **SEC-006 (P1)** - Server Mode `ServerAcademic.tsx` (`posts` / `materials` / upcoming downloads) MUST enforce server-derived `identity` (never client `studentId`/`teacherId`/`author_id`), strict path traversal prevention on storage keys, HMAC-SHA256 signed download tokens bound to authenticated `user.id` and short TTL, and strict separation between `draft` (teacher author / admin only) and `published` (actively enrolled students & verified linked parents).
7. **SEC-007 (P2)** - Handler-level teacher ownership missing in `TimetableModule.tsx:195,353` and `ClassroomModule.tsx:190` in Demo Mode; `DirectoryModule.tsx:626,892` and `FeesModule.tsx:431` rely purely on UI conditional mounting without defensive role assertions in handlers.
8. **SEC-008 (P2)** - `api/media/[id]/route.ts:4-22` serves `cms_media_assets` publicly without auth (intentional for public website CMS images like hero/faculty/experience, MUST NOT ever store student/teacher academic files or ID photos).

---

## 8. Missing API Connections

| UI Feature / Button | Expected Backend Operation | Current State |
|---|---|---|
| Study Material File Upload / Replace (`ServerAcademic` / `StudyMaterialsModule`) | Multipart upload to `POST /api/academic/materials`, private binary write + PG metadata insert | Missing (`ServerAcademic.tsx:140`: `"File attachments are unavailable"`) |
| Study Material Edit / Publish / Unpublish / Delete | `PATCH` & `DELETE /api/academic/materials/[id]` | Missing in Server Mode |
| Study Material Secure Time-Limited Download | `POST /api/academic/materials/[id]/download-token` or signed `GET /api/academic/materials/[id]/download` | Missing in Server Mode |
| Homework Student Submission & Teacher Review | `POST /api/academic/homework/[id]/submit` & `PATCH` review | Missing in schema, API, and UI |
| Admin Attendance Oversight in Dashboard | `GET /api/academic` attendance summary/records for Admin | API allows batch list (`read.ts:18-19`), UI blocks admin (`ServerAcademic.tsx:97`, `ServerDashboardShell:110-112`) |
| Admin / Teacher / Student / Parent Audit Log & Overview Metrics in Dashboard | `GET /api/admin/audit-logs`, overview stats | `AuditLogs` API exists only inside CMS (`/api/admin/audit-logs`), unmounted in `ServerDashboardShell` |
| Online Classroom, Digital Student ID, Assessments/Certificates in Server Mode | Real DB schema + endpoints | Currently unavailable placeholders in `ServerDashboardShell.tsx:118-131` |
| Payment Proof Upload & Printable Receipt Voucher (`ServerFees`) | Private proof upload + receipt detail view | `ServerFeePayer.tsx:41`: `"No proof upload is available."`; receipts are plain text list only |

---

## 9. UI Controls Without Functional Actions

| Control | Exact Reference | Defect |
|---|---|---|
| Modal Close button in `DashboardShell.tsx` (`historyModal`) | `src/components/dashboard/DashboardShell.tsx:4475-4485` | Button body is completely empty whitespace; invisible on screen, lacks `aria-label` |
| Clear Search button in `AuditLogsModule.tsx` | `src/components/dashboard/AuditLogsModule.tsx:423-442` | Button body is completely empty whitespace; invisible on screen |
| Upload Modal Close button in `StudyMaterialsModule.tsx` | `src/components/dashboard/StudyMaterialsModule.tsx:1804-1806` | Button body is completely empty whitespace |
| Parent Header `"Print Student ID"` button | `src/components/dashboard/DashboardShell.tsx:3576-3583` | Prints unapproved cards without validation |
| Admin Overview Dashboard Cards (Server Mode) | `src/components/dashboard/ServerDashboardShell.tsx:103-131` | Clicking `"Examinations"`, `"Attendance Tracking"`, `"Digital Student IDs"`, `"Online Classrooms"`, `"Audit Logs"` opens static `"unavailable"` card |
| Teacher/Student/Parent `"Overview"` & `"Online Classroom"` & `"Digital Student ID"` (Server Mode) | `src/components/dashboard/ServerDashboardShell.tsx:118-131` | Renders `"This module is currently unavailable for your account"` |
| Teacher `"BatchesModule"` form | `src/components/dashboard/BatchesModule.tsx:1-341` | Dead component never rendered by `DashboardShell.tsx` |

---

## 10. Demo vs Server Mode Discrepancies

| Area | Demo Mode (`NEXT_PUBLIC_AUTH_MODE !== "server"` & `NODE_ENV !== "production"`) | Server Mode (`isServerAuthMode()`) | Risk |
|---|---|---|---|
| Persistence | `sessionStorage` + `localStorage` + IndexedDB (`demoStorage.ts`, `studyMaterialStorage.ts`) | PostgreSQL (`drizzle-orm`) + `/api/*` | Production mode accidentally failing if `.env.local` has `NEXT_PUBLIC_AUTH_MODE=demo` (`MODE-001`) |
| Registration Queue UI | `RegistrationApprovalsModule` (client `localStorage`) | `RegistrationsModule` (requires `NEXT_PUBLIC_AUTH_MODE === "server"`) | Admin sees wrong/missing approval screen when `NODE_ENV=production` + `NEXT_PUBLIC_AUTH_MODE=demo` |
| Study Materials | Binary file simulation in IndexedDB + draft/publish/edit/delete/resource types | Text-only `academic_posts`, always published, no files/edit/delete | **Total workflow failure in Server Mode**; Teacher 4 vs Student 0 mismatch |
| Parent Child Switcher | Missing in Demo (`DashboardShell.tsx:674-690`); hardcoded `"Mrs. Amina Rahman"` | Working `<select id="workspace-child">` (`ServerDashboardShell.tsx:88-99`) | Multi-child parents stuck on 1st child in Demo |
| Teacher KPI & Overview | Rich cards + roster summary | Minimal `"unavailable"` fallback message for `Overview` | Confusing UX in Server Mode |
| Fee Proof Upload & Receipts | Base64 proof uploads + printable `FeeReceiptModal` | No proof uploads (`ServerFeePayer:41`), text-only receipt lines | Missing visual receipt parity in Server Mode |
| Attendance / Timetable / Exams | Attendance (4 statuses with bug), weekly grid timetable, MCQ mock exams, merit certificates | Mark/correct attendance (teacher only), agenda timetable, offline marks-entry assessments only | Admin attendance view missing in Server Mode; Demo MCQ leaks answers |
| Online Classroom / Digital ID / Audit Logs | Full client modules (`ClassroomModule`, `IdCardManagementModule`, `AuditLogsModule`) | Missing in `ServerDashboardShell` (`unavailable`) | Admin Audit Logs live in `/cms` Account tab instead of Dashboard |

---

## 11. Priority-Ranked Repair Plan

### Phase P0 - Security, Mode Alignment & Study Materials End-to-End (Blocker)
1. **`MODE-001` Fix**: Replace all inline `NEXT_PUBLIC_AUTH_MODE === "server"` / `!== "server"` checks across 17 API routes and `RegistrationsModule.tsx` with `isServerAuthMode()`.
2. **`MAT-001` Fix (Server Mode Private Study Materials Pipeline)**:
   - Create additive migration `drizzle/0013_academic_materials_and_homework.sql` extending `academic_posts` (`status`, `resource_type`, `description`, `file_name`, `mime_type`, `file_size_bytes`, `storage_key`, `updated_at`, `deleted_at`) + creating `homework_submissions` table.
   - Implement private file storage adapter (`src/lib/academic/fileStorage.ts`) storing files in a private server directory (`PRIVATE_STORAGE_DIR` / `.aroush-private-storage`, never in `public/`, zero raw bytes/base64 inside PostgreSQL).
   - Implement HMAC-SHA256 short-lived user-bound download token utility (`src/lib/academic/downloadToken.ts`) + `POST`/`PATCH`/`DELETE` `/api/academic/materials` and `GET /api/academic/materials/[id]/download` (re-verifying auth, enrollment/parent-link/teacher-batch authorization, `published` gate, `nosniff`, `private, no-store`, and graceful missing-file handling).
   - Upgrade `ServerAcademic.tsx` Study Materials & Notices & Homework views so Teacher/Admin can upload real files (<= 15 MB PDF/DOCX/PPTX/JPG/PNG), save drafts, edit/replace files, publish/unpublish, soft-delete, and Students/Parents see only published materials for active enrollments and download securely.
3. **`MAT-002` + `SEC-001` Fix (Demo Mode Study Materials)**:
   - Fix `canManageMaterial` (`studyMaterialStorage.ts:556`) to deny cross-teacher edits across shared subjects.
   - Fix `isMaterialVisibleToRole` & `SAMPLE_BATCHES` class normalization so `Batch Alpha (Class IX-X)` works cleanly for enrolled Class IX & X students without bypassing enrollment/subject/draft gates, and pass fallback-free `currentStudentId` / active enrollment checks consistently.
4. **`SEC-002`, `SEC-003`, `SEC-004` Fix**:
   - Remove `students[0]` fallback in `FeesModule.tsx:195`.
   - Fix `EXAM_RESULTS` student scoping (`AssessmentsModule.tsx:971`), block `Parent` from taking/submitting student mock exams (`lines 2143, 2356`), validate enrollment on marks entry.
   - Default `DigitalIdCard.tsx:33` to `"draft"` and guard `DashboardShell.tsx:3579` Parent `"Print Student ID"` button to approved cards only.

### Phase P1 - Academic Workflows (Attendance, Homework Submissions, Timetable, Assessments)
1. **Homework Submissions & Review (`INT-001`)**: Wire student submission (`POST /api/academic/homework/[id]/submit`, supporting text and optional private file) and teacher review/feedback (`PATCH`), visible across Student, Parent, Teacher, and Admin portals.
2. **ServerDashboardShell Real Module Routing (`INT-002`)**:
   - Separate `"Study Materials"`, `"Homework"`, and `"Notices & Circulars"` views cleanly in `ServerDashboardShell` & `ServerAcademic`.
   - Add Admin Attendance Oversight view, Assessments & Marks summary view for Admin, Dashboard Audit Logs viewer (reading `/api/admin/audit-logs`), and real DB Overview summaries for all 4 roles (never hiding broken tabs behind fake data - keep genuinely unbuilt modules like Online Video Rooms clearly marked unavailable).
3. **Demo Attendance & Assessment Consistency (`INT-003`, `INT-005`)**:
   - Unify attendance percentage calculation to `calculateAttendanceStats` across `DashboardShell` and `AttendanceModule`.
   - Restrict `AttendanceModule` to enrolled students & assigned teacher subjects, preserve `"late"` and `"excused"` in edit modal.
   - Pass dynamic `currentTeacherName` into `NoticesModule`, enforce handler teacher checks in `TimetableModule` & `ClassroomModule`, and fix hardcoded defaults (`std-101`, `2026-10-15`, evaluator names) in `AssessmentsModule`.

### Phase P2 - Parent Oversight, Fees, Receipt Parity & Registration Fixes
1. **Parent Sibling Switcher & Dynamic Identity (`INT-004`)**: Add sibling switcher in `DemoDashboardShell` for multi-child parents and replace all hardcoded `"Mrs. Amina Rahman"`, `"AA-2026-101"`, `"Taha Rahman"`, `"96.0%"`, `"Rs.2,900 Paid"`, `"96.5%"`, and Admin static KPI strings with dynamic calculations.
2. **Printable Verified Receipts & Safe Image Storage (`DATA-001`)**: Add printable receipt detail modal/view in `ServerFees` (`ServerFeePayer` / `ServerFeeAdmin`) from canonical `fee_receipts`, enforce 2 MB limits + IndexedDB storage for `IdCardManagementModule` / `FeesModule` demo uploads (preventing `localStorage` quota crashes), and unify `formatStudentDisplayId`.
3. **Registration & Setup Validation (`DATA-002`)**: Require non-empty rejection reason in `RegistrationApprovalsModule.tsx`, remove unsafe same-grade student auto-link fallback (`line 89`), filter active enrollments consistently, and remove unused dead `BatchesModule.tsx`.

### Phase P3 - UX Polish, Responsive Layout, Accessibility & Exhaustive Verification
1. **UI Control & Accessibility Cleanup (`UX-001`)**: Fix empty close/clear icon buttons (`DashboardShell:4484`, `AuditLogsModule:440`, `StudyMaterialsModule:1805`), remove raw LaTeX text (`AttendanceModule:442`), deduplicate success banner (`AttendanceModule:303,514`), replace `window.alert`/`window.confirm` with accessible inline/modal UI where safe, clamp `AuditLogsModule` pagination, add Escape handlers to `IdCardManagementModule`.
2. **Test Suite Expansion (Phase 9)**: Add Windows-compatible disposable PostgreSQL + Next.js HTTP + Playwright authenticated browser tests exercising ALL 4 portals (`Admin`, `Teacher`, `Student` + sibling/other student, `Parent` with 2 children), verifying Study Materials upload -> draft isolation -> publish -> download -> edit/unpublish -> delete -> missing file handling, Homework submissions, Authorization `403`/`401` checks, and desktop `1440px` + mobile `390px` responsive layouts.

---

## 12. Test Evidence (Baseline & Post-Repair Verification)

### Baseline Pre-Repair Run (`2026-12-13`)
- `npm run typecheck`, `npm run lint`, `test:auth-profiles`, `test:attendance`, `test:fees`, `test:timetable`, `test:online-classes`, `test:examinations`, `test:cross-portal`, `test:digital-id`, `test:audit-logs`, `test:content`, `test:contrast`, and `test:browser-qa` exited `0`; `test:media` exited `1` (offline sandbox blocked Unsplash HEAD requests); `npm run db:ping` exited `1` (`[object Object]`, hosted Neon unreachable / `TEST_DATABASE_URL` empty).

### Post-Repair Verification Executed After Final Code Edit (`2026-12-13`)
- `npm run typecheck` (`tsc --noEmit`): exit `0` (0 errors).
- `npm run lint` (`eslint`): exit `0` (0 errors; 6 pre-existing `@next/next/no-img-element` warnings in `DigitalIdCard.tsx:366`, `FeesModule.tsx:2226,2499,2658`, `IdCardManagementModule.tsx:1040,1612`).
- `npm run build` (`next build`, Next.js 16.4.6 Turbopack, unsandboxed for `next/font/google`): exit `0` (`Compiled successfully in 3.2s`, `45/45` static/dynamic pages and API routes generated including `/api/academic/materials`, `/api/academic/materials/[id]/download`, and `/api/academic/homework`).
- `node scripts/verify-attendance-postgres.mjs` (local Windows PostgreSQL 18.6 disposable cluster + Next.js HTTP server + Playwright Chrome desktop `1440px` & mobile `390px`): exit `0` (`5m40s`):
  - Applied all migrations `0000_shallow_beast` through `0013_academic_materials_and_homework` in order.
  - Verified schema constraints/indexes, HTTP session auth, accounts/recovery, setup & browser setup, fee ledger & fee browser, and academic DB workflows.
  - Verified `verifyMaterialsAndFourPortalE2E`: unauthenticated `401` and spoofed-magic-byte `400` upload rejection, private disk persistence under `PRIVATE_STORAGE_DIR` (none in `public/`), `storageKey` stripped from JSON, draft hiding across Student/Parent + `403` draft download, cross-teacher `403` & unrelated-parent `403`, publish sync across Admin/Teacher/Student/Parent, HMAC-signed PDF download + tampered token `403`, homework submit & teacher review workflow visible to Parent, graceful `404` (`file_missing`) on deleted backing file, soft delete cleanup, audit logs, and Playwright Chromium upload -> reload persistence -> Student browser file download -> Parent/Admin visibility -> Audit Logs at both `1440px` and `390px` with zero horizontal overflow.
- `npm run test:auth-profiles`: exit `0` (6/6 passed).
- `npm run test:attendance`: exit `0` (16/16 passed).
- `npm run test:fees`: exit `0` (17/17 passed).
- `npm run test:timetable`: exit `0` (20/20 passed).
- `npm run test:online-classes`: exit `0` (10/10 passed).
- `npm run test:examinations`: exit `0` (22/22 passed).
- `npm run test:cross-portal`: exit `0` (17/17 passed).
- `npm run test:digital-id`: exit `0` (10/10 passed).
- `npm run test:audit-logs`: exit `0` (15/15 passed).
- `npm run test:content`: exit `0`.
- `npm run test:contrast`: exit `0`.
- `npm run test:browser-qa`: exit `0` (15/15 passed).

---

## 13. Remaining Scope Boundaries & Operational Notes

1. Server-mode private uploads default to `.aroush-private-storage/` (or `PRIVATE_STORAGE_DIR`) outside `public/` rather than external S3/R2 buckets because no cloud storage SDK dependency was requested or provisioned; `src/lib/academic/fileStorage.ts` isolates storage behind a focused module boundary.
2. Live hosted Neon PostgreSQL connectivity (`npm run db:ping`) and public Unsplash image fetches (`npm run test:media`) depend on external credentials/network access (`DATABASE_URL` in `.env.local`) that were not exercised against production data; migration `0013_academic_materials_and_homework.sql` should be applied cleanly to the target PostgreSQL database before deploying server-mode uploads.
3. Server-mode modules that still have no database schema or external integration (live video classroom rooms, server-side digital student IDs, server-mode online MCQ exam engine, server-mode fee proof attachment uploads) remain explicitly marked as unavailable rather than stubbed, while verified fee receipts (`ServerReceiptsCard.tsx`), Admin attendance oversight, Admin assessments oversight, dashboard Audit Logs (`ServerAuditLogs.tsx`), and file-backed Study Materials/Homework (`ServerMaterialsView.tsx`) are fully database-backed.
4. Windows disposable PostgreSQL verification requires `LOCAL_POSTGRES_BIN` (defaults on Windows to `C:\Program Files\PostgreSQL\18\bin`) and a local Chrome/Edge or Playwright Chromium binary (`scripts/attendance-integration/browserLauncher.mjs`).
