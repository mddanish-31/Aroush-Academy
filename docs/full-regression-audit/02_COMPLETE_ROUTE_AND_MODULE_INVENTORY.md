# 02 - Complete Route and Module Inventory

Baseline: commit `64a6963 refactor(cms): consolidate color token grid`. Inventory taken from `Get-ChildItem src -Recurse` in this session.

## 1. Runtime modes (governs every portal)

| Item | Evidence | Behaviour |
|---|---|---|
| Server mode switch | `src/lib/auth/mode.ts:1-3` | Server mode when `NEXT_PUBLIC_AUTH_MODE === "server"` OR `NODE_ENV === "production"`. |
| Duplicated inline switch | `src/components/dashboard/DashboardShell.tsx:97`, `src/lib/auth/AuthContext.tsx:59`, `src/components/auth/LoginForm.tsx:19`, `src/components/auth/RegisterForm.tsx:634`, `src/proxy.ts:5` | Same expression copied in 5 places instead of importing `isServerAuthMode()`. |
| Dashboard split | `DashboardShell.tsx:160-162` | Server mode renders `ServerDashboardShell`; otherwise the localStorage Demo shell. |
| Proxy | `src/proxy.ts:4-21` | In server mode, redirects `/dashboard`, `/cms`, `/developer` to `/login` when no session cookie. Cookie presence only; role checks happen in pages and APIs. |
| Startup hook | `src/instrumentation.ts:1-6` | Runs `runCmsStartupSync()` on Node runtime boot. |

Resolved since the 2026-12-13 report: the prior finding that 17 API routes required `NEXT_PUBLIC_AUTH_MODE === "server"` no longer reproduces. A repository search in this session found `NEXT_PUBLIC_AUTH_MODE` only in the 6 files listed above; API routes call `isServerAuthMode()`.

## 2. Page routes (`src/app`)

| Route | File | Purpose | Guard |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Public homepage (`WebsiteSections` in server mode, `DemoHomeRenderer` otherwise) | Public, `MaintenanceGate` |
| `/[slug]` | `src/app/[slug]/page.tsx` | CMS custom pages | Public |
| `/faq`, `/privacy`, `/terms` | `src/app/{faq,privacy,terms}/page.tsx` | System pages | Public |
| `/login`, `/register` | `src/app/{login,register}/page.tsx` | Auth forms | Public |
| `/activate` | `src/app/activate/page.tsx` | Activation and recovery token redemption | Public; page is `"use client"` (line 1), so it cannot export `metadata` |
| `/dashboard` | `src/app/dashboard/page.tsx:14-27` | All four portals | Server mode: `getCurrentUser()`, redirect `/login`; developer redirected to `/developer` |
| `/cms` | `src/app/cms/page.tsx:14-29` | Website CMS | Server mode: `academy-admin` or `developer` |
| `/developer` | `src/app/developer/page.tsx:13-22` | Same `CmsWorkspace` as `/cms` | Same role rule (duplicate route) |
| `/developer/preview` | `src/app/developer/preview/page.tsx` | CMS live preview | Not inspected line by line in this session |
| `/robots.txt`, `/sitemap.xml` | `src/app/robots.ts`, `src/app/sitemap.ts` | SEO, read CMS (`getPublicCms`, `getPublicPages`) | Public |

## 3. API routes (34 handlers, `src/app/api`)

| Domain | Routes | Methods |
|---|---|---|
| Health and public | `/api/health`, `/api/public/academics`, `/api/enquiries`, `/api/media/[id]` | GET, GET, POST, GET |
| Auth | `/api/auth/login`, `logout`, `me`, `register`, `change-password`, `credential` | POST, POST, GET, POST, POST, POST |
| Admin | `/api/admin/account`, `accounts`, `audit-logs`, `developers`, `enquiries`, `recovery`, `registrations`, `registrations/[id]/approve`, `registrations/[id]/reject`, `setup`, `teachers` | mixed GET/POST/PATCH/DELETE |
| Academic | `/api/academic` (GET, POST actions `attendance|timetable|post|remark|assessment|mark`, PATCH actions `cancelTimetable|publishAssessment`), `/api/academic/materials` (POST, PATCH, DELETE), `/api/academic/materials/[id]/download` (GET), `/api/academic/homework` (POST, PATCH) | |
| Attendance and assignments | `/api/attendance` (GET), `/api/assignments` (GET) | |
| Finance | `/api/fees` (GET, POST, PATCH), `/api/fees/payee` (PUT), `/api/fees/qr` (GET) | |
| CMS | `/api/cms` (GET, PATCH), `/api/cms/pages` (GET, POST, PATCH, DELETE), `/api/cms/media` (GET, POST, PATCH, DELETE), `/api/cms/sync` (GET, POST) | |

Per-route auth, validation and defects are in `09_SECURITY_AND_AUTHORIZATION_AUDIT.md`.

## 4. Server-mode portal navigation map

Tab lists: `DashboardShell.tsx:99-151`. Tab-to-module routing: `ServerDashboardShell.tsx:54-132`.

| Role | Tab | Server module | Status |
|---|---|---|---|
| Admin | Overview & Fee Ledger | `ServerFees role="academy-admin"` (`:104`) | Connected (`/api/fees`) |
| Admin | Registrations / Registration Approvals | both `RegistrationsModule` (`:121`) | Connected; duplicate tabs |
| Admin | Students & Faculty Directory / Academic Setup & Batches | both `ServerSetup` (`:108`) | Connected; duplicate tabs |
| Admin | Attendance Tracking | `ServerAcademic view="attendance"` (`:114`) | Read-only day view |
| Admin | Timetable & Rooms | `ServerAcademic view="timetable"` (`:115`) | Connected; no room field exists |
| Admin | Online Classrooms | fallback card (`:122-131`) | Placeholder "unavailable in server mode" |
| Admin | Examinations | `ServerAcademic view="results"` (`:118`) | Read-only count of marks |
| Admin | Study Materials | `ServerAcademic view="materials"` (`:116`) | Connected (upload, edit, delete) |
| Admin | Notices & Circulars | `ServerAcademic view="notices"` (`:117`) | Connected (create only) |
| Admin | Digital Student IDs | fallback card | Placeholder |
| Admin | Audit Logs | `ServerAuditLogs` (`:105`) | Connected |
| Admin | Website CMS | link card to `/cms` (`:103`) | Connected |
| Teacher | Overview | `ServerAcademic view="overview"` (`:120`) | Connected (counts) |
| Teacher | Online Classroom | fallback card | Placeholder |
| Teacher | My Students | `ServerAssignments` (`:109`) | Connected |
| Teacher | Attendance | `ServerAcademic view="attendance"` | Connected (mark and correct) |
| Teacher | Timetable & Batches | `ServerAcademic view="timetable"` | Connected (create, cancel) |
| Teacher | Test Series & Marks | `ServerAcademic view="results"` | Connected (draft, marks, publish) |
| Teacher | Study Materials | `ServerAcademic view="materials"` | Connected |
| Teacher | Notices | `ServerAcademic view="notices"` | Connected (batch-scoped) |
| Teacher | Student remarks (added `:54`) | `ServerAcademic view="remarks"` | Write only; teacher cannot list remarks (see 04) |
| Student | Overview, Enrolled Subjects, Timetable, Attendance, Tests & Marks, Study Materials, Notices, Fee Receipts, Student remarks | Server modules | Connected |
| Student | Online Classroom, Digital Student ID | fallback card | Placeholder |
| Parent | same as Student plus child selector (`:89-101`) | Server modules keyed by `profile.id` | Connected |
| Parent | Online Classroom, Digital Student ID | fallback card | Placeholder |
| All | Account (added `:54`) | `ServerAccount` | Connected |

## 5. Data and library layers

| Layer | Files |
|---|---|
| DB client | `src/db/index.ts` (Neon serverless + Drizzle) |
| Schema | `src/db/schema/{academic,admissions,attendance,audit,cms,cohorts,config,enums,finance,identity,people,taxonomy}.ts` |
| Migrations | `drizzle/0000..0013`; snapshots only `drizzle/meta/0000..0009_snapshot.json` (listed this session) |
| Auth | `src/lib/auth/*` (18 files) |
| Academic | `src/lib/academic/{access,downloadToken,fileStorage,markAttendance,materials,posts,read,results,timetable}.ts` |
| Setup and admissions | `src/lib/academy/setup.ts`, `src/lib/admissions/{approve,register}.ts` |
| Attendance read | `src/lib/attendance/*` |
| Finance | `src/lib/finance/{ledger,payee,rules}.ts` |
| CMS | `src/lib/cms/*` (14 files) and `src/lib/cms/sync/*` (7 files) |
| Demo-only | `src/lib/demoStorage.ts`, `studyMaterialStorage.ts`, `auditService.ts`, `src/data/*`, Demo dashboard modules |

## 6. Feature presence summary

| Feature | Server mode | Demo mode |
|---|---|---|
| Notifications (push, email, in-app bell) | Not present. Notices are the only broadcast mechanism. | Not present |
| Media uploads | CMS images (`/api/cms/media`, DB base64), academic files (`fileStorage.ts`, local disk) | Browser storage |
| Downloads | `/api/academic/materials/[id]/download` with HMAC token | Object URLs |
| Reports and exports | Enquiry CSV only (`/api/admin/enquiries`) | Audit log JSON export |
| Online classroom, ID cards, certificates, online MCQ exams | Absent | Present (browser only) |
