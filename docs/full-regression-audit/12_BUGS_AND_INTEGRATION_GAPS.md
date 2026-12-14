# 12 - Bugs and Integration Gaps Register

Consolidated register of findings from reports 03 through 11. No fixes applied (read-only audit).

| ID | Severity | Confidence | File : Line | Summary | Report |
|---|---|---|---|---|---|
| SEC-01 | High | Confirmed | `src/lib/auth/credentials.ts:62` | Global `redeem:global` (100/hr) limit enables unauthenticated 1-hour DoS on all activations and password resets | 09 |
| SEC-02 | High | Confirmed | `login/route.ts:44`, `register/route.ts:26`, `change-password/route.ts:16`, `credential/route.ts:13`, `admin/recovery/route.ts:18`, `fees/payee/route.ts:21`, `enquiries/route.ts:13` | Leftmost `x-forwarded-for` trusted (rate-limit bypass); 6 routes skip `.slice(0,45)` against `varchar(45)` `ip_address` (503 crash) | 09 |
| SEC-03 | High | Confirmed | `academic/materials/route.ts:32`, `academic/homework/route.ts:38`, `cms/media/route.ts:29` | Unbounded `await request.formData()` buffers arbitrary payload sizes in memory before validation | 05, 07, 09 |
| ADM-01 / TCH-01 / SEC-04 | High | Confirmed | `src/lib/academy/setup.ts:124-131` (+ `posts.ts:29`, `materials.ts:43-50`, `read.ts:24-27`, `markAttendance.ts:25`) | Deactivating a teacher leaves `users.status` active, sessions live, and academic write access intact | 03, 04, 09 |
| ADM-02 / SEC-05 | High | Confirmed | `src/lib/academy/setup.ts:151` | Updating class/board on an inactive student silently flips status back to `"active"`; deactivation does not revoke sessions or pause enrollments | 03, 09 |
| CMS-01 | High | Likely | `src/lib/cms/sync/syncService.ts:75,110-158,405` | `getCmsSyncReport` loads up to 200 media blobs via `loadDatabaseSnapshotSource(7000)` | 07 |
| DB-01 | High | Confirmed | `drizzle/meta/` (`0000..0009_snapshot.json` vs migrations `0000..0013`) | Drizzle snapshot drift: `db:generate` will compare schema against `0009` instead of `0013` | 11 |
| ADM-11 / SEC-06 | Medium | Confirmed | `src/app/api/admin/account/route.ts:44-60,91`; `login.ts:80` | Admin email edit keeps stale `email_verified_at`, lacks max length, omits email from audit, misses `err.cause?.code` for `23505` | 03, 09 |
| STU-01 / SEC-07 | Medium | Confirmed | `src/lib/academic/downloadToken.ts:8-18` | Random per-process signing key fallback breaks downloads across workers/restarts when `FILE_SIGNING_SECRET` unset | 05, 09 |
| STU-02 | Medium | Confirmed | `src/lib/academic/materials.ts:336-350` | Homework resubmission resets `status` to `"submitted"` without clearing old `feedback`, `reviewed_by_id`, `reviewed_at` | 05 |
| TCH-02 | Medium | Confirmed | `src/lib/academic/read.ts:130` | Remarks query returns empty array for teachers/admins; teacher cannot see remarks they recorded | 04 |
| ADM-04 / PAR-05 | Medium | Confirmed | `DashboardShell.tsx:99-151`, `ServerDashboardShell.tsx:108,121-131` | Duplicate Admin tabs (`Registrations`/`Registration Approvals`, `Directory`/`Academic Setup`); dead `"unavailable in server mode"` tabs (`Online Classroom`, `Digital Student ID`) | 03, 06, 10 |
| ADM-05 | Medium | Confirmed | `ServerAcademic.tsx:127-140,208,212` | Admin cannot author/publish assessments or correct attendance if a teacher is unavailable | 03 |
| ADM-06 / TCH-07 | Medium | Confirmed | `src/lib/academic/materials.ts:116,241` | Notices cannot be edited, drafted, or deleted; draft assessments cannot be deleted (`results.ts` has no delete) | 03, 04 |
| ADM-07 / SEC-09 | Medium | Confirmed | `src/app/api/admin/registrations/[id]/reject/route.ts:52-55` | Returns raw `error.message` with 400 on unexpected errors; omits `Cache-Control: private, no-store` | 03, 09 |
| SEC-08 | Medium | Confirmed | `src/lib/academic/materials.ts:525,538` | Material author retains download access after batch reassignment; draft branch allows batch teacher download of another author's draft with token | 04, 09 |
| SEC-10 | Medium | Likely | `src/lib/admissions/register.ts:44-55,85` | Non-UUID `class_id`/`board_id` causes PG `22P02` -> 503; `"register:" + clientIp` risks `varchar(255)` overflow | 09 |
| SEC-11 | Medium | Confirmed | `src/app/api/academic/materials/[id]/download/route.ts:28` | `?disposition=inline` serves uploaded user files inline on the app origin | 09 |
| SEC-12 | Medium | Confirmed | `src/app/api/assignments/route.ts:21-22`; `src/lib/academic/read.ts:15,31` | `developer` receives 409 on `/api/assignments` and 503 on `/api/academic` instead of 403 | 09 |
| PAR-01 | Medium | Confirmed | `src/app/api/` (absent) | No API to manage/unlink/verify `parent_student_links` after approval | 06 |
| PAR-02 | Medium | Confirmed | `src/lib/finance/ledger.ts:128-139` | Pending UPI submissions ignored in balance check (unlimited overlapping proofs) | 06, 08 |
| CMS-02 | Medium | Confirmed | `src/lib/cms/content.ts:201-202` | Key-order-sensitive `JSON.stringify` prevents legacy footer preset auto-upgrade against Postgres `jsonb` | 07 |
| CMS-03 | Medium | Confirmed / Likely | `src/lib/cms/pagesStore.ts:207-208` | Identical sync call on draft and publish branches; missing version lock and ID-based PATCH (delegated audit) | 07 |
| CMS-04 | Medium | Confirmed | `src/app/cms/page.tsx:17-18`, `src/app/developer/page.tsx:16-17` | DB errors caught as `null`, redirecting signed-in users to `/login` | 07 |
| CMS-05 | Medium | Confirmed / Likely | `src/lib/cms/mediaStore.ts:163,221` | `updateMediaAssetMeta` lacks transaction; `deleteMediaAsset` skips reference check | 07 |
| CMS-11 | Medium | Confirmed | `src/instrumentation.ts:1-6` | Boot-time FS sync writes fail on read-only serverless deployments | 07 |
| GAP-01 | Medium | Confirmed | `src/lib/academic/read.ts:79` | Admin-created batch posts/notices attributed to `batch.teacherName` | 08 |
| GAP-02 | Medium | Confirmed | `src/lib/finance/ledger.ts:106` | `obligation` creation does not check `enrollments.status === "active"` | 08 |
| GAP-03 | Medium | Confirmed | Server mode overall | No notification engine, printable fee receipt, academic/fee CSV export, or fee void/refund | 02, 03, 05 |
| ADM-08..10, STU-03..05, STU-07, PAR-03, PAR-06, TCH-03..06, CMS-07..10, SEC-13..18 | Low | Confirmed / Likely | See individual reports | Non-blocking validation, UX, status-code, orphaned-file, casing/palette, cleanup, and Demo-only items | 03-10 |

## Prior items confirmed resolved on `64a6963`
- Wave 1 fixes: `EnquirySection` `requiredLabel`, `HeroGallery` `preload` removal, `/faq` accordion classes, `Button`/`Card` CSS classes, `readJsonRecord` on 5 routes, targeted `readFeeQrTarget`.
- Wave 2B: `CmsColorTokenGrid` shared cleanly with independent state and resets.
- Prior `NEXT_PUBLIC_AUTH_MODE === "server"` API split: resolved (API routes use `isServerAuthMode()`).
- Prior server-mode study material upload/homework gap: resolved via migration `0013`, `/api/academic/materials`, `/api/academic/homework`, `/api/academic/materials/[id]/download`, and `ServerMaterialsView`.
