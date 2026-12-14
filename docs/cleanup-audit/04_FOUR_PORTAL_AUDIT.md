# 04 - Four-Portal and Auth Architecture Audit

- **Scope:** All 4 portals (`academy-admin`, `teacher`, `student`, `parent`), `33` components in `src/components/dashboard/` (`36,376`L), `18` files in `src/lib/auth/` (`1,863`L), `6` files in `src/data/` (`2,771`L), `18` domain libs in `src/lib/` (`4,104`L), and `src/types/index.ts` (`747`L).

---

## 1. Current vs Proposed Simplified Portal Architecture

```text
CURRENT (Coupled Monolith):
  src/app/dashboard/page.tsx
        |
        v
  DashboardShell.tsx (4,778L, bundles BOTH paths)
    |-- [if IS_SERVER_AUTH_MODE] --> ServerDashboardShell.tsx (148L)
    |      |-- Server* (11 files) + RegistrationsModule.tsx (2,442L total)
    |      |-- Dead tabs: Online Classroom(s), Digital Student ID(s) -> "unavailable"
    |      |-- Duplicate tabs: "Registrations" & "Registration Approvals" -> same UI
    |      |-- Duplicate tabs: "Directory" & "Academic Setup" -> same <ServerSetup/>
    |
    |-- [else Demo Mode] ----------> DemoDashboardShell (inline in DashboardShell.tsx)
           |-- 14 next/dynamic Demo modules (30,300+ lines, fetch=0)
           |-- 11 useDemoStorage keys + src/data/* hardcoded samples
           |-- BatchesModule.tsx (342L) orphaned, 0 callers

PROPOSED (Clean Entry Split):
  src/app/dashboard/page.tsx (RSC)
    |-- [isServerAuthMode()] ------> ServerDashboardShell.tsx (slim nav, server modules only)
    |-- [else Demo Mode only] -----> next/dynamic(DemoDashboardShell.tsx)
                                      (shared <StudentParentPortalView>, <PortalNav>,
                                       modularized Directory sub-tabs, zero production weight)
```

---

## 2. God-Component Decomposition

### A. `src/components/dashboard/DashboardShell.tsx` (`4,778` lines, `203 KB`)
1. **Production Coupling:** Statically imports `ServerDashboardShell` (`line 7`) and splits inside one giant file (`line 160`), instead of letting `src/app/dashboard/page.tsx` load only the active shell.
2. **Render-Time State Mutation (`lines 208-268`):** `DemoDashboardShell` invokes `setPrevResolvedRole`, `setActiveRole`, and `setActiveTab` synchronously inside the component render body.
3. **3x Copy-Pasted Navigation (`lines 743-1470`):** Renders mobile context bar (`743-888`), mobile tab bar (`890-1026`), and desktop sidebar (`1029-1470`) independently.
4. **Student & Parent Near-Exact Copy-Paste (`lines 2635-4172`, `1,537` lines):** Identical profile cards, `October 2026` hardcoded ledgers, payment history tables, and Digital ID previews stacked even when dedicated tabs exist.
5. **Confirmed Demo Logic / Identity / UI Defects:**
   - **Dead `ROLE_METRICS` branches:** `teacher`/`student`/`parent` entries (`lines 128-217`) are unused; only `adminMetrics` is rendered (`"9 Active"`, `"Rs.13,800 Collected"` - never recalculated).
   - **Hardcoded KPIs (`1693-1783`):** Student `"Academic Attendance"` hardcoded `"96.0%"`; Parent `"October Fee Standing"` hardcoded `"Rs.2,900 Paid"` (`Rs.0 Outstanding` even when ward Taha Rahman owes Rs.1,400!); Parent `"Monthly Attendance"` hardcoded `"96.5%"`.
   - **No Parent Sibling Switcher (`674-690`):** Always picks first linked student (whereas `ServerDashboardShell.tsx:88-100` has `<select id="workspace-child">`); mobile/parent headers hardcode `"Taha Rahman (AA-2026-101)"` and `"Mrs. Amina Rahman"`.
   - **Teacher KPI Attendance Mismatch (`587-589`):** Counts `(present || late) / total` (excludes `excused`), whereas `AttendanceModule.tsx:214-217` counts `(present + excused) / total`.
   - **Unapproved ID Card Modal Bypass (`485-495`, `3579`):** Parent header `"Print Student ID"` calls `openIdCardModal` without checking `cardStatus === "approved"`.
   - **Blank Close Button (`4475-4485`):** `historyModal` close button has an empty body (invisible button).

### B. `src/components/dashboard/DirectoryModule.tsx` (`5,994` lines, `234 KB`)
- Subscribes to `12` `useDemoStorage` keys with `>30` `useState` hooks and `0` API calls.
- **`1,832`-line `selectedStudent` modal (`2046-3878`)** re-implements full mini-versions of `AttendanceModule`, `AssessmentsModule`, `FeesModule`, and `DashboardShell`'s `auditLedgerModal` (`5322-5574`).
- **Confirmed Bugs:** Hardcodes `"2026-10-12"`, `"October 2026"`, Flow A temp password `"student2026"` (`:2755`), `"Online Physics Mechanics & Optics Mock Exam"` (`:3257-3269`) for EVERY student exam result regardless of `examId`, `AA-2026-${s.id.replace("std-", "")}` ID assumptions, `5` empty close button bodies (`:1332, 2216, 4690, 5391, 5668`), and calculates attendance excluding `"late"` (contradicting `attendanceCalculations.ts:90-95`).
- **Recommendation:** Should not simply be split blindly into tiny files in the abstract - extract **shared sub-tab views** reused with `AttendanceModule`/`FeesModule`/`AssessmentsModule` (`~5,994L -> <1,200L`) and isolate `ServerSetup.tsx` cleanly.

---

## 3. Server vs Demo Portal Feature Parity & Dead-End Tabs

| Portal Area | Server UI + PostgreSQL | Demo UI (`src/components/dashboard/`) | Mismatch / Gap Finding |
|---|---|---|---|
| **Admin Nav Routing** | `ServerDashboardShell.tsx` | `ROLE_NAV_ITEMS` in `DashboardShell.tsx:99-151` | Server sidebar renders BOTH `"Registrations"` & `"Registration Approvals"` mapped to identical `<RegistrationsModule />`; BOTH `"Students & Faculty Directory"` & `"Academic Setup & Batches"` route to `<ServerSetup />` (no profile inspection/add student in server mode); `"Online Classrooms"` & `"Digital Student IDs"` route to `"unavailable"`. |
| **Teacher / Student / Parent Nav** | `ServerDashboardShell.tsx` | `DashboardShell.tsx` | `"Online Classroom"` & `"Digital Student ID"` render `"This module is currently unavailable in server mode"` (`:130`). `"Student remarks"` only exists in Server mode (`:54, 119`). |
| **Fees & Payments** | `ServerFees`, `ServerFeeAdmin`, `ServerFeePayer`, `ServerReceiptsCard` (`355`L) + `ledger.ts` | `FeesModule.tsx` (`3,160`L) + `FeeReceiptModal` | Server uses integer `amount_paise`, single central payee, dynamic `/api/fees/qr` SVG, and `discount`/`waiver` only. Demo has base64 proof screenshot upload (5MB quota risk), `"correction"`/`"refund"`, recurring billing rules, per-subject payment destinations, AND dangerous `students[0]` fallback (`FeesModule.tsx:195`). |
| **Study Materials & Homework** | `ServerMaterialsView.tsx` (`673`L) + `materials.ts` (disk storage + HMAC download tokens + **homework & submissions**) | `StudyMaterialsModule.tsx` (`2,750`L, IndexedDB) + dead `studyMaterialDownload.ts` (`75`L) | **Demo defect (Teacher 4 vs Student 0):** Class IX student `std-105` (Rohan) gets `0` materials due to strict `matClass !== stdClass` against Class X batch names (`Batch Alpha (Class IX-X)`), plus missing default `currentStudentId`, `status === "active"` mismatch (`:190`), `canManageMaterial` cross-teacher edit gap, and `window.alert`/`confirm`. Server mode adds full homework upload & teacher review missing in Demo. |
| **Timetable** | `ServerAcademic` + `timetable.ts` (flat timestamped `timetable_events`, `pg_advisory_xact_lock`, cancel only) | `TimetableModule.tsx` (`2,103`L) + `TimetableEventCard.tsx` | Demo has recurring Mon-Sun 7-day calendar grid; tab says `"Timetable & Rooms"` though NEITHER DB schema nor UI has a Room field! |
| **Examinations & Certificates** | `ServerAcademic` (`results`) + `results.ts` (teacher draft -> complete batch marks -> publish) | `AssessmentsModule.tsx` (`3,696`L) + `ExamCertificateModal` | Online MCQ exams (`mockExamData.ts`, answer keys exposed in `localStorage`, parent can submit student's exam!) & certificates are 100% Demo-only (`0` DB/API). |
| **Online Classrooms** | Unavailable in Server mode | `ClassroomModule.tsx` (`1,820`L) + `classroomData.ts` | **100% UI-only** (`fetch=0`, `0` DB/API). `INITIAL_CHAT_MESSAGES` & `getSessionParticipants` dead (`0` refs). |
| **Digital Student IDs** | Unavailable in Server mode | `IdCardManagementModule.tsx` (`2,023`L) + `DigitalIdCard.tsx` (`1,098`L) | **100% UI-only** (`fetch=0`, `0` DB/API). Unbounded base64 photos in storage; QR encodes non-existent `https://aroush.academy/verify/id`; hardcodes campus address and signature despite `usePublishedSite()`; `cardStatus` defaults `"approved"`. |
| **Notices & Audit** | `ServerAcademic` (`notices`) & `ServerAuditLogs` (`97`L) | `NoticesModule.tsx` (`607`L) & `AuditLogsModule.tsx` (`1,091`L) | Demo `NoticesModule:103` hardcodes `"Azhar Sir (Faculty)"` for EVERY teacher. Demo `AuditLogsModule:423-442` has an empty clear-search button body. |
| **Developer Provisioning** | `POST /api/admin/developers` + `cms/provision.ts` | N/A | Backend route exists with **0** callers (`ServerAccount.tsx` exposes teacher provisioning and recovery only). |

---

## 4. `src/lib/auth/` (18 Files, 1,863 Lines) Audit

| Group | Files / Findings | Action | Priority |
|---|---|---|---|
| **Mode Detection Duplication** | `mode.ts` (`7`L, `45` callers) is duplicated inline as `process.env.NEXT_PUBLIC_AUTH_MODE === "server" \|\| process.env.NODE_ENV === "production"` in `src/proxy.ts:5`, `LoginForm.tsx:19-20`, `RegisterForm.tsx:634`, `DashboardShell.tsx:97`, and `AuthContext.tsx:59`. | `SIMPLIFY` callers to import `isServerAuthMode()` | P1 |
| **Dead Exports** | `guard.ts:16` `requireRole` (`0` callers); `authTypes.ts:5,6,39,138` (`AccountActivationStatus`, `RecordLinkStatus`, `RegistrationStatus`, `ROLE_DESCRIPTIONS` - all `0` callers). | `SIMPLIFY` (remove dead exports) | P1 / P2 |
| **Mixed Context Architecture** | `AuthContext.tsx` (`406`L) bundles server cookie state (`serverAuth`) with 6 Demo mutation callbacks that immediately error (`"Unsupported..."`) when `isServerMode` is true. | `SIMPLIFY` (split Server vs Demo provider) | P1 |
| **Demo-Only Auth Helpers** | `authGuard.ts:32` `parseStoredAuthUser` (only called by `demoAuthAdapter.ts:87`); `demoAuthAdapter.ts` (`519`L, unexport `DemoAccountDefinition`/`INITIAL_*`). | `MERGE` / `SIMPLIFY` | P2 / P3 |
| **Duplicated Provisioning** | `provisionTeacher.ts` (`40`L), `cms/provision.ts` (`35`L, dead), and `admissions/approve.ts` copy the same user insert + 24h SHA-256 `password_reset_tokens` creation logic. | `SIMPLIFY` (shared token helper) | P3 |
| **Clean Core Server Modules** | `cookie.ts` (`10`L), `credentials.ts` (`79`L), `identifier.ts` (`35`L), `loadServerIdentity.ts` (`46`L), `login.ts` (`114`L), `password.ts` (`72`L), `profile.ts` (`67`L), `profileTypes.ts` (`20`L), `requestSafety.ts` (`45`L), `session.ts` (`105`L). | `KEEP` | P3 |

---

## 5. `src/data/` (6 Files, 2,771L) & Non-Auth `src/lib/`

- Every `src/data/*` file (`academicMasterData`, `classroomData`, `dashboardModulesData`, `enrollmentFeeData`, `mockExamData`, `studentIdCardsData`) has **zero** imports from `Server*`, `src/app/api/*`, or `scripts/db-seed.ts`. They are purely Demo mode fixtures.
- **Unnecessary / Bloated Utility Modules:**
  - `src/lib/studyMaterialDownload.ts` (`75`L): `REMOVE` (`0` callers in `src/` & `scripts/`).
  - `src/lib/attendanceCalculations.ts` (`460`L): Only `calculateAttendanceStats` & `AttendanceStats` are used by app code; `8` exports are completely dead (`src=0, scripts=0`), and `6` are script-only (`verify-attendance.ts`). -> `SIMPLIFY` (P2).
  - `src/lib/academic/access.ts`: Remove `assignedBatch` & `enrolledStudent` (`0` callers). -> `SIMPLIFY` (P2).
  - `src/lib/finance/rules.ts`: Remove `academyToday` (`0` callers; duplicates `kolkataToday`). -> `SIMPLIFY` (P2).
  - `src/data/classroomData.ts`: Remove `INITIAL_CHAT_MESSAGES` & `getSessionParticipants`. -> `SIMPLIFY` (P1).
