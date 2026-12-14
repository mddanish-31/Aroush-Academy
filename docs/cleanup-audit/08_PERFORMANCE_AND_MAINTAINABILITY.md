# 08 - Performance, Security, and Maintainability Findings

---

## 1. Bundle Size and Rendering Performance Findings

1. **`DashboardShell.tsx` (`4,778`L, `203 KB`) Static Coupling to `ServerDashboardShell`:**
   - Although the 14 Demo modules use `next/dynamic`, `DashboardShell.tsx` (`line 7`) statically imports `ServerDashboardShell`, while `src/app/dashboard/page.tsx` renders `<DashboardShell />` for both modes. Consequently, **every production `/dashboard` load parses all `4,778` lines of `DashboardShell.tsx`** (including `useDemoStorage`, `enrollmentFeeData.ts` [1,036L], `dashboardModulesData.ts` [966L], `attendanceCalculations.ts` [460L], `demoAuthAdapter.ts`, `ROLE_NAV_ITEMS`, and all inline JSX for Admin/Teacher/Student/Parent demo overviews & 4 modals) before branching on `IS_SERVER_AUTH_MODE` at `line 160`!
   - **Fix:** Split `src/app/dashboard/page.tsx` so server mode mounts `ServerDashboardShell` directly and demo mode lazily loads `DemoDashboardShell`.
2. **CMS Media Blob Over-Fetching (`src/lib/cms/sync/syncService.ts:109-143, 405`):**
   - `getCmsSyncReport(true)` runs on every `/cms` open (`GET /api/cms/sync`), executing `loadDatabaseSnapshotSource(7000)` which queries and base64-decodes up to `200` uncached rows from `cms_media_assets` (up to `2 MB` each) only to discard `dbSource.missingLocalMedia` without ever reading it!
3. **`GET /api/fees/qr` Query Amplification (`src/app/api/fees/qr/route.ts:19`):**
   - Calls `readFees(actor, studentId, page)` (up to `10` SQL queries across obligations, adjustments, payments, receipts, submissions, enrollments) just to generate one QR SVG, and fails if the target obligation sits on `page >= 1` when `page` isn't passed.
4. **Home Page Forced Dynamic Bypass of Cache Components (`src/app/page.tsx:10`):**
   - Calls `await connection()` unconditionally even though `readPublishedCms()` already uses `"use cache"` + `cacheTag("website-cms")`, bypassing static/ISR shell caching on `/`.
5. **Sequential Queries in `src/lib/academic/read.ts:66-135` & Double Fetch in `enquiriesStore.ts:81-120`:**
   - `readAcademic()` runs `8` sequential `await db.select(...)` queries (independent events/assessments/remarks can be awaited concurrently); `listEnquiries()` runs two `LIMIT 500` queries when filtered.
6. **Client-Side `gsap` Weight (`FooterIllustration.tsx`):**
   - `FooterIllustration.tsx` imports `gsap` (`^3.15.1`) on every page displaying the footer solely for 12 simple infinite `sine.inOut` SVG CSS-equivalent transform loops.
7. **Unbounded Base64 in `localStorage`/`sessionStorage` (Demo Mode):**
   - `FeesModule.tsx` (`:734-742`, `:2951-2955`) and `IdCardManagementModule.tsx` (`:323-338`) convert uploaded payment proofs, QR images, and ID photos into `data:` URLs and persist them inside `sessionStorage` + `localStorage` (`IdCardManagementModule` without even a file-size cap), risking 5MB quota exhaustion.

---

## 2. Largest Maintainability Hotspots and Quantified Line-Reduction Opportunities

| Hotspot Area | Current Lines | Proposed Structural Fix | Estimated Net Reduction |
|---|---:|---|---:|
| **Dead & Obsolete Standalone Files** (`cms-*.txt`, `scratch/*`, `BatchesModule`, `studyMaterialDownload`, `tokens.ts`, `Pricing.tsx`, obsolete docs/scripts) | 8,712 | Delete verified dead artifacts (plus `841 KB` unused `classroom_hero.jpg` & `174 KB` `qa-output/*.log`) | **-8,712 L** |
| **CMS Sync, Generated TS, Demo CMS, Duplicate Route** (`src/content/generated/*`, `src/lib/cms/sync/*`, `demoClient`, `Demo*Gate`, `CmsSyncPanel`, `/developer`) | ~5,500 | Replace 5 content/sync layers with 1 CLI exporter + ~45L JSON snapshot fallback reader on `published-content.json` | **-3,600 to -4,000 L** |
| **`DirectoryModule.tsx`** | 5,994 | Reuse shared `Attendance`/`Assessments`/`Fees` views instead of `1,832`L embedded student-modal re-implementations | **-3,500 to -4,500 L** |
| **`DashboardShell.tsx`** | 4,778 | Decouple `ServerDashboardShell` entrypoint, unify `3x` nav (`743-1470`), merge Student/Parent duplicate portals (`2635-4172`), drop dead `ROLE_METRICS` | **-2,200 to -2,800 L** |
| **`CmsWorkspace.tsx` + `CmsFooterManager.tsx`** | 2,342 | Extract `useCmsWorkspace` hook, remove dead `showActions`/action props, share `CmsColorTokenGrid`, drop demo/sync branches | **-900 to -1,200 L** |
| **Public / Auth UI Monoliths (`RegisterForm`, `Header`, `EnquirySection`)** | 3,389 | Split `ServerRegisterForm` vs `DemoRegisterForm`; extract `<NavMenuItem>`, `<AuthRoleMenu>`, `<EnquiryField>` & CSS classes | **-1,200 to -1,600 L** |
| **`src/app/globals.css`** | 1,616 | Prune 8 dead selectors/keyframes, 22 unused vars, duplicate reduced-motion blocks; resolve `:hover` `!important` issues | **-250 to -350 L** |
| **Audit / Academic Route Boilerplate & Shared Utilities** (`4` academic routes, `40` inline `audit_logs`, `attendanceCalculations`, `mode.ts` checks, `18` unused schema aliases) | ~2,000 | Centralize `academicApiHelper`, `recordServerAudit`, `isServerAuthMode()`, trim dead exports | **-400 to -600 L** |

**Conservative Total Complexity Reduction:** Eliminating ~**20,500 to 23,500 lines** (~27%-31% of `src/` + test/root bloat) and `51` unnecessary files (plus `26` merge consolidations) without removing any active production feature.

---

## 3. Maintainability Hazards Requiring Deliberate Engineering Judgment

1. **Inline Environment Flag Checks Bypass `isServerAuthMode()`:**
   - `src/proxy.ts:5`, `LoginForm.tsx:19-20`, `RegisterForm.tsx:634`, `DashboardShell.tsx:97`, and `AuthContext.tsx:59` inline `process.env.NEXT_PUBLIC_AUTH_MODE === "server" || process.env.NODE_ENV === "production"` instead of importing `isServerAuthMode()` from `src/lib/auth/mode.ts`. Any future auth-mode change requires updating 6 places.
2. **Design System Split Identity:**
   - `AGENTS.md:18` asserts `#2F4156` Navy / `#567B8D` Teal / `#C8D9E6` Sky Blue / `#F5F0EB` Beige, whereas the entire website (`globals.css`, `DEFAULT_DESIGN_TOKENS`, `DEFAULT_FOOTER_DESIGN`) runs Limestone / Brick / Sage / Ink & Terracotta / Warm Ivory, with only `CmsSyncPanel.tsx` using `#2F4156`. Leaving this unresolved causes future automated work to re-introduce clashing hex codes.
3. **Demo vs Server Architectural Decision:**
   - Maintaining full `useDemoStorage` implementations of modules that either don't exist on the server (`ClassroomModule`, `IdCardManagementModule`, Online Mock Exams, Certificates) or lag in server UX (`DirectoryModule` student/guardian inspector, weekly calendar view in `TimetableModule`) drives `>30,000` lines of client-only code and masks real backend gaps (`"This module is currently unavailable in server mode"`). Long-term maintainability benefits most from progressively backing/retiring Demo modules or gating Demo mode strictly to dev/storybook testing rather than shipping 2 parallel ERPs.
4. **Silent Wrong Data & Security Bugs Found in Demo Modules:**
   - Demo `AssessmentsModule` exposes `correctOptionIndex` in `localStorage` and allows `role === "parent"` to submit exams as `"student"` (`:2143-2153`), while `setExamResults` (`:971`) overwrites other students' attempts on that `examId`.
   - Demo `FeesModule:195` silently falls back to `students[0]` on missing student lookup (`role === "student"`).
   - Demo `StudyMaterialsModule:515-548` & `canManageMaterial:556-572` hide materials from `Class IX` students (`std-105` gets `0` results while teacher sees `4`) and allow another teacher in the same subject to edit/delete a peer teacher's uploads.
   - Demo `NoticesModule:103` stamps `"Azhar Sir (Faculty)"` on every teacher's notice; `DashboardShell` parent KPIs hardcode `"Rs.2,900 Paid"` and `"96.5%"` even when balance is unpaid.
