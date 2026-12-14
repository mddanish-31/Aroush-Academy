# 02 - Unused Files, Dead Code, and Duplicate Implementations

Every candidate below was verified with repository-wide static import tracing, route/package inspection, and case-sensitive symbol search across all `.ts`, `.tsx`, `.mjs`, `.js`, and `.css` files in `src/`, `scripts/`, `scratch/`, and root configs. No file was flagged on zero direct imports alone without checking dynamic imports, Next.js conventions, `package.json`, and string references.

---

## 1. Phase 2 Classification Distribution (All 373 Files)

| Phase 2 Category | Files | Meaning |
|---|---:|---|
| `A. Definitely unused` | 9 | Zero live runtime/script/test dependencies; safe deletion candidates |
| `B. Probably obsolete` | 37 | Superseded artifacts, generated duplicates, historical logs, dormant SaaS UI, broken test scripts |
| `C. Referenced indirectly` | 2 | Framework/barrel entrypoints (`src/instrumentation.ts`, `src/content/generated/index.ts`) whose sole purpose is obsolete pipeline wiring |
| `D. Required by framework conventions` | 39 | Next.js routes, API route handlers, `src/proxy.ts`, config files, Drizzle snapshots/journal |
| `E. Required only for testing or development` | 95 | `scripts/*`, `docs/*`, `qa-output/*`, Demo UI portal modules/fixtures/client gates |
| `F. Required for production` | 191 | Active SSR/RSC pages, Postgres/Drizzle backend, auth/CMS core, production UI components, migrations |

---

## 2. Category A - Definitely Unused Files and Unreachable Runtime Code (`src=0, scripts=0`)

| Item | Lines / Size | Evidence | Recommended Action | Priority | Risk |
|---|---:|---|---|---:|---|
| `cms-integration-review.txt` | 662L (39.5 KB) | Untracked raw `git diff` text file dumped in repository root (`0` references). | `REMOVE` | P0 | Low |
| `cms-review.txt` | 1,789L (148.0 KB) | Untracked raw `git diff` text file dumped in repository root (`0` references). | `REMOVE` | P0 | Low |
| `src/components/dashboard/BatchesModule.tsx` | 342L | Export `BatchesModule` appears once (`line 14`). Zero static or `next/dynamic` imports. Replaced by `AcademicSetupModule.tsx` ("batches" tab) and `ServerSetup.tsx`. Also hardcodes 4 subject `<select>` options (`:250-253`). | `REMOVE` | P0 | Low |
| `src/lib/studyMaterialDownload.ts` | 75L | `src=0, scripts=0`. Exports (`sanitizeFilename`, `formatDownloadableContent`, `triggerTextDownload`) referenced only in abandoned `scratch/verify_downloads.mjs` & `scratch/verify_full_website.mjs`. | `REMOVE` | P0 | Low |
| `public/images/classroom_hero.jpg` | 841,797 B | Sole file under `public/`; `0` references anywhere in `src/` or `scripts/` (only cited in stale `README.md`). | `REMOVE` | P1 | Low |
| `src/styles/tokens.ts` | 151L (3.67 KB) | `0` imports across `src/` & `scripts/`. Stale duplicate of `globals.css` (`1-138`) & `DEFAULT_DESIGN_TOKENS` with color/font drift. | `REMOVE` | P1 | Low |
| `src/app/api/admin/developers/route.ts` | 28L | `POST /api/admin/developers` has `0` callers across `src/` and `scripts/` (no UI invokes developer provisioning). | `REMOVE` (or wire UI in `ServerAccount`) | P1 | Low |
| `src/lib/cms/provision.ts` | 35L | `provisionDeveloper()` is imported solely by dead `/api/admin/developers/route.ts`. | `REMOVE` (with route) | P1 | Low |
| `account_invitations` table & `invitation_activation_status` enum (`src/db/schema/admissions.ts:48-70`, `enums.ts:52-56,66`) | 29L schema | `0` DB queries anywhere in `src/` or `scripts/`. Replaced by `password_reset_tokens` (`purpose = "activation"`). Only matched string is demo key in `demoStorage.ts:24`. | `SIMPLIFY` (drop via new migration) | P1 | Medium |

*(Note: `scripts/compare-dashboard-regression.mjs` [114L] is also Category A - zero callers anywhere and fails on uninstalled `import sharp from "sharp"`.)*

---

## 3. Category B / E - Dead Exports, Unused Types, and Broken / Unreferenced Scripts

### 3A. Dead Exports Inside Active Files (`src=0, scripts=0`)

| File : Line | Dead Exported Symbol(s) | Verification Evidence | Action |
|---|---|---|---|
| `src/lib/auth/guard.ts:16` | `requireRole` | `getCurrentUser` has `src=20`; `requireRole` has `src=0, scripts=0`. | `SIMPLIFY` (remove export) |
| `src/lib/auth/authTypes.ts:5,6,39,138` | `AccountActivationStatus`, `RecordLinkStatus`, `RegistrationStatus`, `ROLE_DESCRIPTIONS` | Case-sensitive scan across `src/` and `scripts/` confirms `0` external consumers. | `SIMPLIFY` (remove exports) |
| `src/lib/cms/sync/mediaSync.ts:216` | `countLocalMediaAssets` | `src=0, scripts=0` (entire `mediaSync.ts` is slated for `REMOVE`). | `REMOVE` |
| `src/lib/academic/access.ts:38,47` | `assignedBatch`, `enrolledStudent` | `src=0, scripts=0`. | `SIMPLIFY` |
| `src/lib/finance/rules.ts:8,16` | `academyToday` (dead), `FinanceError` (internal) | `academyToday` (`0` callers) duplicates active `kolkataToday` (`feeTypes.ts:26`). | `SIMPLIFY` |
| `src/lib/attendanceCalculations.ts:14..349` | `ATTENDANCE_POLICY`, `SubjectAttendanceSummary`, `calculateSubjectBreakdown`, `MonthlyAttendanceSummary`, `calculateMonthlyBreakdown`, `StudentAttendanceSummary`, `generateSessionId`, `ScheduledSessionItem` | App code ONLY imports `calculateAttendanceStats` & `AttendanceStats`. `8` exports have `src=0, scripts=0`; `6` more are script-only (`verify-attendance.ts`). | `SIMPLIFY` |
| `src/data/classroomData.ts:188,190` | `INITIAL_CHAT_MESSAGES`, `getSessionParticipants` | `src=0, scripts=0`; leftover stubs for unbuilt classroom chat. | `SIMPLIFY` |
| `src/content/types.ts:441` | `BuiltInSectionId` | `0` refs anywhere (plus `MediaKind`, `VideoSource`, `RoleItem` have `0` component consumers). | `SIMPLIFY` |
| `src/types/index.ts:113,201..332` | `PaymentSubmissionStatus`, `RoleDescriptor`, `NavLink`, `FeatureHighlight`, `OnboardingStep`, `MarqueeItem`, `CourseGroup`, `FacultyMember`, `AcademyCenterInfo` | `0` refs across `src/` & `scripts/` (superseded by `src/content/types.ts`). Also `HeroContent` (`:272`), `TeachingPillar` (`:325`), `PricingTier` (only dormant `Pricing.tsx`). | `SIMPLIFY` |
| `src/db/schema/*.ts` | `18` camelCase table/enum aliases (`userRole`, `userStatus`, `loginAttempts`, `passwordResetTokens`, `parentStudentLinks`, `academicClasses`, `academicBoards`, `academicSubjects`, `accountInvitations`, `auditLogs`, `numberSequences`, etc.) | Every query across `src/` & `scripts/` imports snake_case Drizzle objects (`users`, `academic_classes`, etc.), never camelCase aliases. | `SIMPLIFY` |
| `src/components/dashboard/*.tsx` + `src/lib/*` internal types/props | `8` `*ModuleProps`/`*CardProps` (`AuditLogsModuleProps`, `DigitalIdCardProps`, etc.) + `10` helpers in `studyMaterialStorage.ts` + `6` in `timetableUtils.ts` + `3` in `fileStorage.ts` + `SetupError`, `ApproveResult`, `DemoStorageKey`, `isDemoStorageAvailable` | `src=0, scripts=0` external callers; internal helpers needlessly exported. | `SIMPLIFY` (unexport) |

### 3B. Obsolete / Broken Scratch, Script, Dormant UI, and Docs Artifacts

- **`scratch/` (`6` files, `571`L):** All `6` are legacy Task 03 / Task 11 ad-hoc scripts (`verify_demo_storage.mjs`, `verify_downloads.mjs`, `verify_full_website.mjs`, `verify_module_render.mjs`, `verify_production_homepage.mjs`, `verify_roadmap_consistency.mjs`) referencing deleted files (`RolesOverview.tsx`, `homepageContent.ts`), removed `ROADMAP_ITEMS`, dead `studyMaterialDownload.ts`, and removed emojis/em-dashes (`"Download .txt ↓"`). -> **`REMOVE` all 6 (P1)**.
- **`scripts/` dead or broken (`5` unreferenced + `3` broken `npm` targets):**
  - Unreferenced: `compare-dashboard-regression.mjs` (`REMOVE`, missing `sharp`), `cms-initial-content.ts` (`REMOVE`, redundant with `saveCmsDraft`), `verify-safety.mjs` (`MERGE`), `verify-backup-restore.mjs` (`INVESTIGATE`), `verify-cms.ts` (`INVESTIGATE`).
  - Broken in `package.json`: `verify-auth-profile-browser.mjs` (explicitly deprecated in `docs/backend/profile-identity.md:35`), `db-test-phase-a.ts` (violates `NOT NULL` columns added in `drizzle/0003`).
- **`qa-output/` (`7` files, `2,427` lines, `174 KB`):** Local runtime logs generated by test runs (`gitignored`) -> **`REMOVE` (P2)**.
- **Dormant Landing Modules (`3` files, `392`L):**
  - `src/components/landing/Pricing.tsx` (`224`L): Gated off (`showPricing: false`), contains SaaS tier cards (`Starter Academy` / `Growth Campus`) unrelated to coaching admissions -> **`REMOVE` (P1)**.
  - `src/components/landing/FinalCta.tsx` (`60`L, `final-cta: false`, marked "Legacy Closing Banner") & `src/components/landing/Reviews.tsx` (`108`L, `showSampleReviews: false`) -> **`INVESTIGATE` (P2)**.

---

## 4. Major Duplicate Implementations Across the Codebase

| Domain | Duplicate / Overlapping Files | Nature of Overlap & Drift |
|---|---|---|
| **CMS Content** | `src/content/*.ts` + `src/lib/cms/defaults.ts` + `published-content.json` + `src/content/generated/*.ts` (6 files, 1,274L) + `demoClient.ts` | 5 copies of the same site data; `src/content/generated/` equals `published-content.json` byte-for-data while `defaults.ts` vs v13 drifted on footer columns, FAQs (9 vs 4), and section headings. |
| **CMS Sync Test Harnesses** | `scripts/cms-sync-driver.mjs` + `cms-sync-http.mjs` + `verify-cms-sync.mjs` vs `scripts/attendance-integration/{configure-driver,http-server,server}.mjs` | Copy-pasted Neon WebSocket patcher and Next.js temp-workspace launcher across both test harnesses. |
| **CMS Portal Routes** | `src/app/cms/page.tsx` (`38`L) vs `src/app/developer/page.tsx` (`31`L) | Identical role guard (`academy-admin` \| `developer`) rendering `<CmsWorkspace />`. Admin links point to `/cms`, developer login routes to `/developer`. |
| **CMS UI Editors** | `CmsDesignTab.tsx` (`:281-364`) vs `CmsFooterDesignPanel.tsx` (`:33-123`); `CmsHomepageOverview` vs `CmsFaqEnquiryEditor` (`customBlock`); `CmsAccountTab` vs `ServerAccount` + `ServerAuditLogs` | Copy-pasted hex color + WCAG 4.5:1 checker tables, duplicate custom-block mutations, and overlapping admin profile/audit log tabs. |
| **FAQ Page Markup** | `src/app/faq/page.tsx` (`:51-139`) vs `DemoPageClientGate.tsx` (`DemoFaqClientGate`, `:56-208`) | Identical FAQ layout where SSR `/faq` lost `.faq-item`/`.faq-chevron`/`.faq-answer` classes + `aria-hidden`. |
| **Four-Portal Shell & Modules** | `DashboardShell.tsx` (`4,778`L) + 14 Demo modules (`~30K`L) vs `ServerDashboardShell.tsx` + 11 `Server*` / `RegistrationsModule` (`2,442`L) | Parallel client (`localStorage`) vs server (`PostgreSQL`) UIs; `DirectoryModule.tsx` (`5,994`L) re-implements `Attendance`/`Assessments`/`Fees` tabs inline; Student & Parent views copy-pasted across `1,537` lines inside `DashboardShell.tsx`; `3x` copy-pasted navigation in `DashboardShell`. |
| **Environment Gate Expression** | `src/lib/auth/mode.ts` vs inline copies in `src/proxy.ts:5`, `LoginForm.tsx:19-20`, `RegisterForm.tsx:634`, `DashboardShell.tsx:97`, `AuthContext.tsx:59` | Same `NEXT_PUBLIC_AUTH_MODE === "server" \|\| NODE_ENV === "production"` expression repeated 5 times outside `mode.ts`. |
| **Header Dropdown Cards** | `src/components/common/Header.tsx` (`1,201`L) | Same 32px icon-box + title + subtitle card and auth role list repeated `6` times (desktop + mobile nav/login/register). |
| **Academic Route Auth/Multipart** | `src/app/api/academic/{route,homework/route,materials/route,materials/[id]/download/route}.ts` | `4` route files duplicate `identity()`, `failure()`, and `FormData` parsing boilerplate. |
| **DB Schema Audit Inserts** | ~40 inline `tx.insert(audit_logs).values(...)` across `18` server files | Only `cms/store.ts` and `finance/ledger.ts` use local helpers; `16` others inline the full column object repeatedly. |
| **TypeScript Runners** | `scripts/loader.mjs` + `--experimental-strip-types` (`11` scripts) vs `tsx` (`15` uses) | Dual TypeScript execution setup across `package.json`. |
