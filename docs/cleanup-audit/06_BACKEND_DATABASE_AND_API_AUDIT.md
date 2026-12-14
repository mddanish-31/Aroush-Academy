# 06 - Backend API Routes, Database Schema, and Migrations Audit

- **Audited Surface:** All **34** App Router handlers in `src/app/api/**` (`1,690`L), `src/db/index.ts` (`16`L), all **13** files in `src/db/schema/*.ts` (`861`L), **14** SQL migrations (`drizzle/0000..0013`), and **11** JSON snapshot/journal files in `drizzle/meta/`.

---

## 1. Cross-Cutting API Route Defects and Duplication (`src/app/api/**`)

1. **Zero-Caller Dead Endpoint (`REMOVE`, P1):**
   - `src/app/api/admin/developers/route.ts` (`28`L) -> `src/lib/cms/provision.ts` (`35`L): zero callers anywhere in `src/` or `scripts/`. Either remove or expose developer provisioning in `ServerAccount.tsx`.
2. **`readJsonBounded` Error-Code Bug (Returns HTTP 503 Instead of 400):**
   - `readJsonBounded()` throws `SyntaxError` (malformed JSON) or `Error("invalid_request")` (missing/oversized payload). Only `cms/route.ts:13-14`, `admin/developers/route.ts:23-24`, and `academic/*` convert these to `400`. Five active routes fall into generic `catch` returning **503 Service Unavailable**:
     - `src/app/api/admin/account/route.ts:41, 89-95`
     - `src/app/api/admin/enquiries/route.ts:46, 58-60`
     - `src/app/api/cms/media/route.ts:70, 83-85`
     - `src/app/api/cms/pages/route.ts:22, 29-31`
     - `src/app/api/enquiries/route.ts:48, 81-85`
3. **Missing `try/catch` DB Guards (Returns Unhandled 500 Instead of 503):**
   - `src/app/api/admin/registrations/route.ts:37-61` (also has a redundant ad-hoc `origin && host` check on a `GET` handler at `L15-27` and an **unbounded `SELECT`** with no `.limit()`)
   - `src/app/api/public/academics/route.ts:14-31`
4. **Heavy / Inefficient Query Patterns:**
   - `src/app/api/fees/qr/route.ts:19`: Executes the entire **10-query `readFees(actor, studentId, page)` loader** across obligations, adjustments, payments, receipts, submissions, and enrollments just to read one obligation's `balancePaise` and `payee`, and breaks if the target obligation sits on `page >= 1` when `page` is omitted! -> **SIMPLIFY (P2)**.
   - `src/lib/cms/enquiriesStore.ts:81-120`: `listEnquiries()` fetches `LIMIT 500` unconditionally to compute summary counts in JS, then issues a second `LIMIT 500` query when filters are active.
   - `src/app/api/enquiries/route.ts:29-37, 71-75`: Writes `'enquiry:<ip>'` rows into auth's `login_attempts` table for rate limiting.
   - `src/lib/cms/mediaStore.ts:178-200`: `updateMediaAssetMeta()` updates `cms_media_assets` and inserts `audit_logs` without a transaction (unlike `uploadMediaAsset` and `deleteMediaAsset`).
   - `src/lib/academic/read.ts:66-135`: Runs `8` sequential `await db.select(...)` queries where independent queries (`events`, `assessments`, `remarks`) can run in parallel via `Promise.all`.
5. **Duplicated Boilerplate & Inconsistent Conventions:**
   - All `4` files under `src/app/api/academic/` (`route.ts`, `homework/route.ts`, `materials/route.ts`, `materials/[id]/download/route.ts`) copy-paste `authIdentity()` / `identity()`, `failure()` / `handleFailure()`, and `FormData` parsing -> **MERGE** into `src/lib/academic/apiHelper.ts` (P2).
   - **Audit Insert Boilerplate:** ~40 inline `tx.insert(audit_logs).values(...)` calls across `18` files (`academy/setup.ts` alone repeats it `10` times, `materials.ts` `5` times, `results.ts` `3` times). Extract a single typed `recordServerAudit(dbOrTx, actor, entry)` helper -> **SIMPLIFY** (P2).
   - **Inconsistent Error Shapes & IP Fallbacks:** `admin/accounts/route.ts` omits `reason`; `registrations/[id]/reject/route.ts:53-54` returns raw `error.message` and omits `Cache-Control`; IP extraction falls back to `"127.0.0.1"` in `login`/`register` vs `"unknown"` in `recovery`/`change-password`/`credential`/`fees/payee`.
   - **`GET /api/cms/sync` & `POST /api/cms/sync`** (`62`L): **REMOVE (P0)** as part of retiring the redundant runtime CMS sync pipeline (`03_CMS_ARCHITECTURE_AUDIT.md`).
   - **Clean `KEEP` Routes (`18` routes):** `health`, `admin/audit-logs`, `admin/recovery`, `admin/setup`, `admin/teachers`, `assignments`, `attendance`, `auth/change-password`, `auth/credential`, `auth/login`, `auth/logout`, `auth/me`, `auth/register`, `cms`, `fees`, `fees/payee`, `media/[id]` (plus `admin/registrations/[id]/approve` minor response shape polish).

---

## 2. Database Schema (`src/db/schema/`) and Drizzle Migration Audit

### Dead Table, Enum, Unused Aliases, and Unused Columns

| Schema File (`Lines`) | Unused / Drifted Item | Verified Callers Outside Schema | Recommended Action |
|---|---|---|---|
| `admissions.ts` (`71`L) | `account_invitations` table (`:48-68`), `accountInvitations` (`:70`) | **`0`** backend queries anywhere (superseded by `password_reset_tokens` `purpose = 'activation'`); string only in `demoStorage.ts` | Drop via forward SQL migration & remove from schema (`P1`) |
| `enums.ts` (`67`L) | `invitation_activation_status` (`:52-56`) + **9** camelCase enum aliases (`userRole`, `userStatus`, `studentStatus`, `teacherStatus`, `batchStatus`, `enrollmentStatus`, `registrationRole`, `registrationStatus`, `invitationActivationStatus`) | **`0`** imports across `src/` & `scripts/` | Remove aliases & drop unused enum with `account_invitations` (`P2`) |
| `identity.ts`, `people.ts`, `taxonomy.ts`, `audit.ts`, `config.ts` | **8** more unused camelCase table aliases (`loginAttempts`, `passwordResetTokens`, `parentStudentLinks`, `academicClasses`, `academicBoards`, `academicSubjects`, `auditLogs`, `numberSequences`) | **`0`** `@/db/schema` imports (every caller uses snake_case `users`, `number_sequences`, etc.) | Remove unused aliases (`P2`) |
| `admissions.ts`, `identity.ts`, `people.ts`, `taxonomy.ts`, `cohorts.ts` | Unused columns with **0** read/write refs in app/scripts: `registrations.guardian_password_hash` (`admissions.ts:26`), `registrations.linked_student_id` (`:29`), `users.avatar_url` (`identity.ts:17`), `teachers.bio` (`people.ts:15`), `students.school_name`/`address` (`:48,52`), `parents.address` (`:73`), `academic_subjects.description` (`taxonomy.ts:39`), `batches.schedule_summary` (`cohorts.ts:23`) | `0` runtime read/write callers | Drop `guardian_password_hash` (`P2`); review/keep optional profile fields only if planned (`P3`) |
| `identity.ts:47`, `finance.ts:79` | `idx_sessions_expires_at` (no expired session cleanup job exists yet) & `idx_fee_payments_reference` (`reference_id` is never queried un-uniquely; `idx_fee_payments_upi_reference` covers UPI checks) | Index-only (`finance.ts:79` redundant) | Add session cleanup cron/opportunistic purge (`P2`); drop `idx_fee_payments_reference` (`P3`) |
| `cms.ts` (`93`L) & `academic.ts` (`117`L) | Missing **7** SQL `CHECK` constraints declared in migrations `0010..0013` (`cms_documents_version_positive`, `cms_revisions_action_valid`, `cms_pages_status_valid`, `cms_media_size_positive`, `enquiries_status_valid`, `academic_posts_file_size`, `homework_submissions_file_size`) | Present in SQL, absent in TS schema | Mirror all `7` `CHECK` constraints in Drizzle TS schema (`P1`) |

### CRITICAL Drizzle Migration Snapshot Drift (`P1` Hazard)

- `drizzle/meta/_journal.json` (`105`L) registers all `14` migrations (`0000_shallow_beast.sql` through `0013_academic_materials_and_homework.sql`).
- However, `drizzle/meta/` ONLY contains snapshot files `0000_snapshot.json` through `0009_snapshot.json`. Hand-written SQL migrations `0010_cms_content.sql` (`22`L), `0011_cms_expansion.sql` (`62`L), `0012_enquiry_workflow_statuses.sql` (`8`L), and `0013_academic_materials_and_homework.sql` (`53`L) have **no** `0010..0013_snapshot.json` files.
- **Consequence:** Running `npm run db:generate` (`drizzle-kit generate`) will compare `src/db/schema/*` against `0009_snapshot.json` instead of `0013`, producing duplicate `CREATE TABLE` DDL for CMS tables/columns (`cms_documents`, `cms_revisions`, `cms_pages`, `cms_media_assets`, `enquiries`, homework/material columns)!
- **Safe Remediation (`INVESTIGATE`, P1):** First mirror the `7` missing `CHECK` constraints into `cms.ts`/`academic.ts`, then regenerate/align Drizzle snapshots against `0013` before running any future `db:generate`. Never modify or delete already-applied `drizzle/0000..0013_*.sql` files.
