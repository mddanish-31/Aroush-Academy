# 08 - Cross-Portal Data Flow Audit

Server mode only unless noted. Flows verified by source inspection unless marked otherwise. No live PostgreSQL end-to-end flow was executed in this session (sandbox has no database connectivity).

## Summary table

| Flow | Source -> Destination | Result | Primary gap |
|---|---|---|---|
| A. Student + parent linkage | Admin approval -> Student & Parent portals | Working (source) | No link management after approval; student deactivation misses session/enrollment; class/board update reactivates inactive student |
| B. Teacher assignment | Admin setup -> Teacher portal | Working (source) | Deactivating teacher leaves session and academic write access active |
| C. Attendance | Teacher mark -> Admin / Student / Parent | Working (source) | Admin read-only single day; remarks update dropped when status unchanged; no lower date bound |
| D. Homework | Teacher create -> Student submit -> Teacher review -> Parent view | Working (source) | Resubmission leaves stale review fields; orphaned files on race/delete; unbounded multipart upload |
| E. Study material | Teacher upload -> Student & Parent download | Working (source) | Ephemeral signing key fallback breaks multi-instance downloads; author retains access after reassignment |
| F. Announcement / notice | Admin or Teacher publish -> Target audience | Partial | No edit, delete, or draft; admin batch post attributed to `batch.teacherName` |
| G. Fees / payments | Admin obligation -> Parent/Student view & submit -> Admin review -> Receipt | Working (source) | Obligation allowed on paused enrollment; unlimited pending proofs; no void/refund/printable receipt |
| H. CMS publish | Editor -> Draft -> Preview -> Publish -> Public site | Working (offline verified for fallback) | `pagesStore` syncs on drafts; key-order-sensitive footer upgrade; `/cms` bounces on DB error; runtime FS writes on read-only hosts |

## Flow A: Admin creates student -> parent linkage -> Student & Parent portals
- Source action: public `POST /api/auth/register` -> `registrations` (`status='pending'`); admin approves in `RegistrationsModule.tsx:225` -> `POST /api/admin/registrations/[id]/approve`.
- Service / tables: `src/lib/admissions/approve.ts` creates `users` (student), `students`, atomic `number_sequences` (`AA-YYYY-NNNN`), reuses/creates `parents`, inserts `parent_student_links` with `is_verified: true` (`approve.ts:196`), issues activation token (`password_reset_tokens`).
- Redemption: user activates via `/activate` -> `POST /api/auth/credential`.
- AuthZ: `getCurrentIdentity` joins `parent_student_links` where `is_verified = true` (`verify-auth-profiles.mjs` passed this session).
- Destinations: Student uses `studentFor` self-scope; Parent selects child via `ServerDashboardShell.tsx:89-101`.
- Gaps: `registrations.linked_student_id` unused (delegated audit); no unlink/re-link API; `approve/route.ts:54-56` returns 400 on DB failure; `setup.ts:151` reactivates inactive students on edit; `setup.ts:142-156` does not suspend `users` or delete `sessions` on deactivation; `redeem:global` cap (`credentials.ts:62`) allows 1-hour global activation lockout.

## Flow B: Admin assigns teacher -> batch/subject -> Teacher portal
- Source action: `ServerAccount` -> `POST /api/admin/teachers` (creates inactive teacher + activation token); `ServerSetup.tsx:85-120` -> `POST/PATCH /api/admin/setup` (`teacherSubject`, `batch`).
- Tables: `users`, `teachers`, `teacher_subjects`, `batches`.
- AuthZ: admin-only on setup/teacher routes. Teacher reads filtered by `batches.teacher_id = profile.id`.
- Destination: `ServerAssignments` (`/api/assignments`), `ServerAcademic` (`/api/academic`).
- Gaps: `setup.ts:124-131` does not suspend `users` or delete `sessions` on teacher deactivation; only `assignments/route.ts:33` checks `teachers.status = 'active'`; academic write routes omit it.

## Flow C: Teacher marks attendance -> Admin -> Student -> Parent
- Source action: `ServerAcademic.tsx:133` -> `POST /api/academic action="attendance"` -> `markAttendance.ts`.
- Tables: `attendance`, `attendance_corrections`, `audit_logs`.
- AuthZ: teacher must own active batch and student must be actively enrolled (`markAttendance.ts:25-28`). Student/Parent read via `GET /api/attendance` (`verify-attendance-api.mjs` passed this session). Admin reads single day via `GET /api/academic` (`read.ts:20-23,132-135`).
- Gaps: `markAttendance.ts:32` returns `unchanged: true` when status matches (drops `remarks` update and skips `version` check); no lower date bound (only future blocked at `:17`); admin has no date-range report, export, or correction action; no server-mode teacher isolation test exists.

## Flow D: Teacher creates homework -> Student -> Parent
- Source action: `ServerMaterialsView.tsx:197` -> `POST /api/academic/materials` (`kind=homework`).
- Student submit: `ServerMaterialsView.tsx:335` -> `POST /api/academic/homework` -> `submitHomework` (`materials.ts:286-391`).
- Teacher review: `ServerMaterialsView.tsx:362` -> `PATCH /api/academic/homework` -> `reviewHomeworkSubmission` (`materials.ts:393-454`).
- Tables: `academic_posts`, `homework_submissions`, `audit_logs`, local disk `.aroush-private-storage/submissions/`.
- AuthZ: student must be actively enrolled in active batch of published non-deleted homework (`materials.ts:305-315`); reviewing teacher must own active batch (`:418-425`); parent sees selected child's submissions only (`read.ts:107`).
- Gaps: unbounded `request.formData()` on submit (`homework/route.ts:38`); resubmission does not clear `feedback`/`reviewed_by_id`/`reviewed_at` (`materials.ts:336-350`); pre-transaction read/write race (`:322-331`); deleting homework orphans submission files (`:253-283`); `due_on` not enforced.

## Flow E: Teacher uploads study material -> Student download -> Parent
- Source action: `POST /api/academic/materials` (`kind=material`, multipart).
- Storage: `fileStorage.ts` checks ext, MIME, magic bytes, 15 MB cap; saves `<uuid>.<ext>` outside `public/`.
- Read + token: `read.ts:70-73` issues 300 s HMAC token bound to `(userId, postId, "material")`.
- Download: `GET /api/academic/materials/[id]/download` -> `authorizeAndReadDownload` (`materials.ts:456-571`).
- AuthZ: student/parent re-checked for enrollment (`:548-557`); `nosniff`, `private, no-store`.
- Gaps: `downloadToken.ts:8-18` ephemeral key fallback breaks multi-instance downloads; `materials.ts:525,538` allow author download after batch reassignment; unbounded `request.formData()` on upload (`materials/route.ts:32`); teacher-only drafts download mismatch if token leaked (`:525-533`).

## Flow F: Admin publishes announcement -> target audience
- Source action: `ServerAcademic.tsx:183` -> `POST /api/academic action="post" kind="notice"`.
- Service / table: `posts.ts:10-36` -> `academic_posts` (`audience`: `all|teachers|students|parents`; `batch_id` nullable for admin only).
- Read: `read.ts:55-64` filters by role audience and active batches (or global).
- Gaps: `read.ts:79` sets `authorName: batch?.teacherName ?? "Academy Administration"`, misattributing admin batch notices to the teacher; no edit/delete/draft (`materials.ts:116,241`); no push/email/unread badge notifications.

## Flow G: Admin creates fee record -> Parent -> Student -> Admin reporting
- Source action: `ServerFees.tsx:53` -> `POST /api/fees` (`obligation|cash|adjustment`).
- Parent/Student view: `GET /api/fees`, `GET /api/fees/qr` (`readFeeQrTarget` in `ledger.ts:72-85`).
- Parent/Student submit: `POST /api/fees action="submit"` -> `payment_submissions` (`status='pending'`).
- Admin review: `PATCH /api/fees action="reviewSubmission"` -> `fee_payments`, `fee_allocations`, `fee_receipts` (`FEE-YYYY-XXXXXX`), `audit_logs`.
- AuthZ: `payerStudent` (`ledger.ts:17-37`) enforces admin / own student / verified parent child. Teacher and developer get 403.
- Gaps: `ledger.ts:106` does not verify `enrollments.status === "active"` on obligation creation; `ledger.ts:128-139` ignores existing pending proofs when checking balance; `rules.ts:15` allows dates through `2100-12-31`; `ledger.ts:25` compares student UUID case-sensitively; detail lists capped at 300 (`ledger.ts:50-53`); no void/refund/printable receipt; no proof attachment upload in server mode.

## Flow H: CMS edit -> preview -> publish -> public website
- Editor: `CmsWorkspace.tsx` -> `/api/cms` (`PATCH`), `/api/cms/pages`, `/api/cms/media`.
- DB: `cms_documents`, `cms_revisions`, `cms_pages`, `cms_media_assets`.
- Sync: post-commit `syncPublishedFromDatabase` -> `src/generated/cms/published-content.json`, `sync-manifest.json`, `src/content/generated/*.ts`, `.aroush-cms-media/`.
- Public render: `src/app/page.tsx:11`, `[slug]/page.tsx`, `faq`, `privacy`, `terms`, `robots.ts`, `sitemap.ts` read `getPublicCms()` / `getPublicPages()`, falling back to `published-content.json`.
- Offline result: `npm run cms:sync:verify` exited 0 this session (`snapshotValid: true`, `sourceGeneratedValid: true`, `publishedVersion: 13`, `sourceExportedVersion: 13`, `status: snapshot_fallback`, `dbAvailable: false`). Live DB publish-to-public flow was NOT tested in this session.
- Gaps: see CMS-01 to CMS-11 in `07_CMS_AND_PUBLIC_WEBSITE_AUDIT.md`.
