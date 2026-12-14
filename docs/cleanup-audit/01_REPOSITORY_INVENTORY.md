# 01 - Repository Inventory

Complete non-build, non-ignored file inventory generated via AST/text traversal of `c:\Users\mddan\Desktop\Aroush-Academy` (excluding `.git/`, `node_modules/`, `.next/`).

---

## 1. High-Level Totals

| Metric | Count | Size / Notes |
|---|---:|---|
| Total inspected files | 373 | 132,855 counted text/code lines (+ 2,427 lines in `qa-output/*.log`), 6,648,112 bytes |
| Git-tracked files | 361 | Tracked in current working branch |
| Untracked / gitignored files present locally | 12 | `cms-integration-review.txt`, `cms-review.txt`, `.env.local`, `next-env.d.ts`, `tsconfig.tsbuildinfo`, `7` `qa-output/*.log` |
| Source files under `src/` | 241 | 76,548 lines, 3,016,141 bytes |

*Methodological note on line counts:* Automated inventory reports `0` counted lines for `public/images/classroom_hero.jpg` (binary image), `tsconfig.tsbuildinfo` (single-line JSON cache), and the `7` `.log` files in `qa-output/` (whose actual line count of `2,427` lines was measured directly).

---

## 2. Files Grouped by Top-Level Directory

| Directory | Files | Counted Lines | Bytes | Summary of Contents |
|---|---:|---:|---:|---|
| `src/` | 241 | 76,548 | 3,016,141 | Next.js App Router pages, API routes, components, content, Drizzle DB schema, domain libs |
| `scripts/` | 53 | 14,404 | 649,963 | Verification suites (`test:*`), DB seed/test runners, browser QA, `attendance-integration/` (`16` files) |
| `drizzle/` | 25 | 26,076 | 739,918 | `14` SQL migrations (`0000..0013`) + `11` JSON metadata files (`_journal.json`, `0000..0009_snapshot.json`) |
| `docs/` | 24 | 4,363 | 382,196 | Context doc, CMS sync audit, Oct 2026 audit suite (`14`), backend specs (`8`) |
| `(root)` | 16 | 10,893 | 814,957 | Configs, `package*.json`, `AGENTS.md`, `README.md`, `LICENSE`, untracked `.txt` diff dumps, local caches |
| `qa-output/` | 7 | 0* | 174,417 | Gitignored local test server logs (`2,427` raw lines across `7` `.log` files) |
| `scratch/` | 6 | 571 | 28,723 | Legacy Task 03 / Task 11 ad-hoc `.mjs` check scripts (tracked in Git) |
| `public/` | 1 | 0* | 841,797 | Single unused image `public/images/classroom_hero.jpg` |
| **Total** | **373** | **132,855** | **6,648,112** | Complete workspace snapshot |

---

## 3. Source Tree Breakdown (`src/` - 241 Files, 76,548 Lines)

| Subdirectory | Files | Lines | Bytes | Role |
|---|---:|---:|---:|---|
| `src/components/dashboard/` | 33 | 36,376 | 1,547,998 | `DashboardShell.tsx`, `17` Demo modules/modals (`33,934`L), `14` Server components (`2,416`L), `feeTypes.ts` (`26`L) |
| `src/components/cms/` | 18 | 7,416 | 292,905 | `CmsWorkspace.tsx`, `CmsPrimitives.tsx`, `16` section/tab editors under `sections/` |
| `src/components/landing/` | 18 | 3,657 | 126,556 | Public homepage sections + `DemoHomeRenderer.tsx` |
| `src/components/common/` | 10 | 3,257 | 116,191 | `Header.tsx`, `Footer.tsx`, `FooterIllustration.tsx`, `PublicSiteFrame.tsx`, `CookieConsent.tsx`, gates |
| `src/components/auth/` | 2 | 1,933 | 76,819 | `LoginForm.tsx`, `RegisterForm.tsx` |
| `src/components/ui/` | 3 | 258 | 6,301 | `Badge.tsx`, `Button.tsx`, `Card.tsx` |
| `src/app/api/` | 34 | 1,690 | 71,714 | Route Handlers across `academic/`, `admin/`, `assignments/`, `attendance/`, `auth/`, `cms/`, `enquiries/`, `fees/`, `health/`, `media/`, `public/` |
| `src/app/` (non-API routes & CSS) | 16 | 2,391 | 66,169 | `layout.tsx`, `globals.css`, `page.tsx`, `robots.ts`, `sitemap.ts`, `cms/`, `developer/`, `dashboard/`, auth & CMS pages |
| `src/lib/cms/` | 21 | 4,423 | 159,330 | `14` core CMS modules (`2,650`L) + `7` sync modules under `src/lib/cms/sync/` (`1,773`L) |
| `src/lib/auth/` | 18 | 1,863 | 63,322 | `AuthContext.tsx`, session/cookie/password/guard/profile server auth + demo adapter & demo accounts |
| `src/lib/academic/` | 9 | 1,213 | 64,912 | PostgreSQL-backed attendance, materials, homework, file storage, HMAC tokens, results, timetable, remarks |
| `src/lib/` (top-level utilities) | 9 | 2,532 | 71,096 | `demoStorage.ts`, `studyMaterialStorage.ts`, `studyMaterialDownload.ts`, `timetableUtils.ts`, `attendanceCalculations.ts`, `auditService.ts`, `onlineClassUtils.ts`, `assessmentVisibility.ts`, `siteUrl.ts` |
| `src/lib/admissions/` | 2 | 493 | 17,220 | `register.ts`, `approve.ts` |
| `src/lib/finance/` | 3 | 222 | 21,395 | `ledger.ts`, `payee.ts`, `rules.ts` |
| `src/lib/academy/` | 1 | 185 | 17,102 | `setup.ts` (classes, boards, subjects, qualifications, batches, enrollments) |
| `src/lib/attendance/` | 3 | 147 | 5,902 | `readAttendance.ts`, `attendanceQuery.ts`, `attendanceTypes.ts` |
| `src/lib/motion/` | 1 | 143 | 4,050 | `MotionProvider.tsx` |
| `src/content/` | 14 | 2,597 | 90,493 | `8` hand-maintained/index modules (`1,323`L) + `6` generated TS clones under `src/content/generated/` (`1,274`L) |
| `src/data/` | 6 | 2,771 | 85,578 | Client-only mock fixtures (`academicMasterData`, `classroomData`, `dashboardModulesData`, `enrollmentFeeData`, `mockExamData`, `studentIdCardsData`) |
| `src/db/` | 14 | 877 | 41,183 | `db/index.ts` (`16`L) + `13` schema files (`861`L) |
| `src/generated/cms/` | 2 | 1,171 | 48,488 | `published-content.json` (`1,156`L) + `sync-manifest.json` (`15`L) |
| `src/types/index.ts` | 1 | 747 | 16,748 | Shared TypeScript types (mixed active portal types + legacy unused public-site types) |
| `src/styles/tokens.ts` | 1 | 151 | 3,673 | Unimported stale design token dictionary |
| `src/` root files | 2 | 35 | 996 | `src/instrumentation.ts` (`7`L), `src/proxy.ts` (`28`L) |

---

## 4. Top 30 Largest Files by Line Count

*(Filtered view excluding raw `package-lock.json` at `7,993`L and Drizzle snapshots `0001..0009` at `2,184`-`4,348`L shows actual application hotspots; full ranked list including generated files sits below.)*

| Rank | File | Lines | Bytes | Category / Observation |
|---:|---|---:|---:|---|
| 1 | `package-lock.json` | 7,993 | 278,101 | npm lockfile (100% parity with `package.json`) |
| 2 | `src/components/dashboard/DirectoryModule.tsx` | 5,994 | 234,263 | Demo monolith (30+ state hooks, embeds 4 submodules) |
| 3 | `src/components/dashboard/DashboardShell.tsx` | 4,778 | 203,110 | Demo + Server shell router, 3x nav, duplicated Student/Parent portals |
| 4 | `drizzle/meta/0009_snapshot.json` | 4,348 | 120,807 | Drizzle snapshot (`0010..0013` snapshots missing) |
| 5 | `src/components/dashboard/AssessmentsModule.tsx` | 3,696 | 175,465 | Demo offline tests + online MCQ engine + certificates |
| 6 | `drizzle/meta/0008_snapshot.json` | 3,593 | 99,356 | Historical Drizzle snapshot |
| 7 | `src/components/dashboard/FeesModule.tsx` | 3,160 | 157,050 | Demo fees UI (overlaps `ServerFees*`) |
| 8 | `src/components/dashboard/StudyMaterialsModule.tsx` | 2,750 | 107,180 | Demo IndexedDB material manager |
| 9-15 | `drizzle/meta/0001..0007_snapshot.json` | 2,184-2,555 | 59,028-69,588 | 7 historical Drizzle snapshots |
| 16 | `src/components/dashboard/TimetableModule.tsx` | 2,103 | 82,829 | Demo 7-day weekly grid + recurring rules |
| 17 | `src/components/dashboard/IdCardManagementModule.tsx` | 2,023 | 77,180 | Demo-only ID card CRUD (0 server backing) |
| 18 | `src/components/dashboard/ClassroomModule.tsx` | 1,820 | 73,622 | Demo-only online session links (0 server backing) |
| 19 | `cms-review.txt` | 1,789 | 147,972 | Untracked `git diff` text dump in repo root |
| 20 | `scripts/qa-browser.mjs` | 1,710 | 80,757 | Stale monolithic Playwright script |
| 21 | `src/app/globals.css` | 1,616 | 39,325 | Global stylesheet with dead classes, 22 unused vars, duplicate reduced-motion rules |
| 22 | `docs/backend/schema-plan.md` | 1,479 | 83,327 | Initial 42-table design proposal (diverges from 27 implemented tables) |
| 23 | `scripts/verify-cross-portal.ts` | 1,476 | 61,678 | Demo cross-portal fixture suite |
| 24 | `src/components/cms/CmsWorkspace.tsx` | 1,316 | 40,898 | Monolithic CMS shell with dual Demo/Server state handlers |
| 25 | `src/components/dashboard/AttendanceModule.tsx` | 1,275 | 44,309 | Demo attendance register |
| 26 | `src/components/auth/RegisterForm.tsx` | 1,268 | 50,988 | Dual Server + Demo registration form in one file |
| 27 | `src/components/common/Header.tsx` | 1,201 | 47,546 | 6x copy-pasted nav dropdown card markup + `<style jsx>` |
| 28 | `src/generated/cms/published-content.json` | 1,156 | 48,047 | Committed CMS JSON snapshot (v13) |
| 29 | `src/components/dashboard/AcademicSetupModule.tsx` | 1,150 | 57,913 | Demo setup module |
| 30 | `src/components/dashboard/DigitalIdCard.tsx` | 1,098 | 37,013 | Demo printable ID card + broken `/verify/id` QR URL |

*(Ranks 31-50 continue with `AuditLogsModule.tsx` 1,091L, `verify-fees.ts` 1,036L, `enrollmentFeeData.ts` 1,036L, `CmsFooterManager.tsx` 1,026L, `dashboardModulesData.ts` 966L, `EnquirySection.tsx` 920L, `verify-cms-sync.mjs` 860L, `RegistrationApprovalsModule.tsx` 854L, `verify-timetable.ts` 850L, `RegistrationsModule.tsx` 821L.)*

---

## 5. Largest Directories by File Count

1. `src/components/dashboard/` - `33` files (`36,376`L)
2. `src/app/api/` - `34` files (`1,690`L; `src/app/` total = `50` files)
3. `scripts/` (root excluding `attendance-integration/`) - `37` files (`12,805`L; total `scripts/` = `53` files)
4. `src/lib/cms/` (including `sync/` 7 files) - `21` files (`4,423`L)
5. `src/components/cms/` (including `sections/` 16 files) - `18` files (`7,416`L)
6. `src/components/landing/` - `18` files (`3,657`L)
7. `src/lib/auth/` - `18` files (`1,863`L)
8. `scripts/attendance-integration/` - `16` files (`1,599`L)
9. `src/content/` (including `generated/` 6 files) - `14` files (`2,597`L)
10. `src/db/` (`db/index.ts` + `schema/` 13 files) - `14` files (`877`L)
11. `docs/audit/` - `14` files (`2,230`L; total `docs/` = `24` files)

---

## 6. Generated, Test, Documentation, and Potentially Obsolete Inventory

- **Generated & Committed CMS Artifacts (`8` files, `2,445`L):**
  - `src/generated/cms/published-content.json` (`1,156`L), `src/generated/cms/sync-manifest.json` (`15`L)
  - `src/content/generated/{index.ts,publishedHero.ts,publishedLanding.ts,publishedLegal.ts,publishedMedia.ts,publishedSite.ts}` (`6` files, `1,274`L)
- **Generated Local Build / Runtime Artifacts (not tracked or temporary):**
  - `tsconfig.tsbuildinfo` (`328,550` B), `next-env.d.ts` (`8`L), `qa-output/*.log` (`7` files, `174,417` B / `2,427` lines)
- **Test & Verification Files (`50` files in `scripts/` + `6` in `scratch/`):**
  - Excluding `cms-initial-content.ts`, `cms-sync.ts`, `db-seed.ts` (operational utilities), `scripts/` holds `50` test/QA/driver scripts; `15` test runners live cleanly under `scripts/attendance-integration/` (`verify-attendance-postgres.mjs` master suite), `10+` standalone `verify-*.ts` files test Demo utilities, and `7` scripts are completely unreferenced by `package.json`.
- **Documentation (`24` files in `docs/` + `README.md`, `AGENTS.md`):**
  - `docs/CONTEXT.md` (`76`L) and `README.md` (`142`L) predate the Postgres/API backend and Limestone/Brick design system; `docs/audit/` holds `11` point-in-time Oct 2026 logs alongside `FOUR_PORTAL_INTEGRATION_REPORT.md` (`2026-12-13`).
- **Immediate Obsolete Candidates Summary:** `cms-integration-review.txt`, `cms-review.txt`, `public/images/classroom_hero.jpg`, `src/styles/tokens.ts`, `src/components/dashboard/BatchesModule.tsx`, `src/lib/studyMaterialDownload.ts`, `src/app/api/admin/developers/route.ts` + `src/lib/cms/provision.ts`, `6` `scratch/*.mjs` files, `5` unreferenced/broken `scripts/*`, `6` duplicate `src/content/generated/*.ts` files, and legacy CMS runtime sync layers (`sync-manifest.json`, `sourceExport.ts`, `mediaSync.ts`, `startupSync.ts`, `instrumentation.ts`, `syncService.ts`, `exportPublished.ts`, `/api/cms/sync`, `CmsSyncPanel.tsx`).
