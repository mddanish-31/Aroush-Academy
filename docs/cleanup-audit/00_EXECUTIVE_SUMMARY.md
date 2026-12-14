# Aroush Academy - Codebase Audit and Complexity Reduction Executive Summary

- **Audit Date:** 2026-12-14
- **Audit Scope:** Complete read-only Principal Software Architect inspection of all **373 files** (**132,855** counted source/text lines, plus **2,427** measured lines in `qa-output/*.log`; **6,648,112 bytes**) across `c:\Users\mddan\Desktop\Aroush-Academy`.
- **Mode:** Strictly Phase 1 READ-ONLY. Zero existing application files, migrations, dependencies, environment files, or Git history were modified.
- **Full Companion Matrix:** [10_FILE_ACTION_MATRIX.csv](./10_FILE_ACTION_MATRIX.csv)

---

## 1. Headline Totals

| Metric | Value | Notes |
|---|---:|---|
| Total repository files audited | 373 | 361 Git-tracked + 12 untracked/gitignored |
| Application source files (`src/`) | 241 | 76,548 lines (3,016,141 bytes) |
| Total counted repository lines | 132,855 | Excludes binary image `.jpg`, `.tsbuildinfo`, and `.log` (`inventory.json`) |
| `REMOVE` candidates | 51 files | 8,712 lines / 1,453,810 bytes |
| `MERGE` candidates | 26 files | 3,430 lines / 189,829 bytes |
| `SIMPLIFY` candidates | 108 files | 52,501 lines / 2,081,814 bytes |
| `INVESTIGATE` items | 18 files | 13,113 lines / 545,657 bytes |
| `KEEP` items | 170 files | 55,099 lines / 2,377,002 bytes |
| Priority breakdown | P0: 25, P1: 64, P2: 80, P3: 204 | Sum = 373 files |

### Non-Destructive Verification Baseline (Executed Prior to Reporting)

All baseline verification commands ran cleanly without mutating tracked repository files:
- `npx tsc --noEmit --incremental false`: exit `0`
- `npm run lint`: exit `0` (`0` errors; `6` `@next/next/no-img-element` warnings in `DigitalIdCard.tsx:368`, `FeesModule.tsx:2226,2499,2658`, `IdCardManagementModule.tsx:1040,1612`)
- `npm run cms:sync:verify`: exit `0` (`publishedVersion: 13`, `sourceExportedVersion: 13`, `snapshotValid: true`, `sourceGeneratedValid: true`, `sourceUpToDate: true`, `dbAvailable: false`, `status: snapshot_fallback`)
- `npm run test:contrast`: exit `0`
- `npm run test:content`: exit `0`
- `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts`: exit `0`
- `npm run test:attendance` (`16/16`), `npm run test:fees` (`17/17`), `npm run test:timetable` (`20/20`), `npm run test:examinations` (`22/22`), `npm run test:audit-logs` (`15/15`), `npm run test:digital-id` (`PASS`), `npm run test:online-classes` (`10/10`), `npm run test:cross-portal` (`17/17`), `npm run test:browser-qa` (`15/15`): all exit `0`

---

## 2. Top Architectural Pain Points

1. **Five-Layer CMS Content and Synchronization Pipeline (5 Copies of the Same Content):**
   Published website copy exists simultaneously across baseline files (`src/content/{hero,landing,media,site,legal}.ts`), default overlays (`src/lib/cms/defaults.ts`), `src/generated/cms/published-content.json` (`1,156` lines) + `sync-manifest.json`, 6 generated TypeScript clones (`src/content/generated/*.ts`, `1,274` lines with zero data difference from the JSON snapshot), and browser `localStorage` CMS (`src/lib/cms/demoClient.ts`, `326` lines). Worse, runtime `src/instrumentation.ts` + `startupSync.ts` + `mediaSync.ts` + `syncService.ts` write files at runtime (failing on read-only serverless hosts), and `getCmsSyncReport(true)` (`src/lib/cms/sync/syncService.ts:405`) pulls and base64-decodes up to `200` uncached `cms_media_assets` blobs from Postgres and discards the result (`missingLocalMedia` is ignored). Meanwhile, `hydrateCmsContent()` (`src/lib/cms/content.ts:201-203`) uses key-order-sensitive `JSON.stringify` equality against Postgres `jsonb`-reordered keys, leaving `published-content.json` v13 stuck with the legacy 2-column footer.
   - **Offline-Clone Protection:** Only `src/generated/cms/published-content.json` (plus a ~45-line reader and an explicit `npm run cms:export` CLI before commit) is genuinely needed so a fresh Git clone without Neon credentials renders the latest published CMS content.
2. **Dual Portal Split-Brain (`Demo` 30K+ Lines vs `Server` 2.4K Lines):**
   `src/components/dashboard/DashboardShell.tsx` (`4,778` lines) statically imports `ServerDashboardShell.tsx` (`148` lines) alongside 14 `next/dynamic` Demo modules totaling ~30K lines (`DirectoryModule.tsx` at `5,994` lines alone). Production/server builds use `ServerDashboardShell` (`11` `Server*` files + `RegistrationsModule.tsx`), yet `ROLE_NAV_ITEMS` exposes dead-end tabs (`Online Classrooms`, `Digital Student IDs`), duplicates `Registrations` and `Registration Approvals` onto the exact same component, and maps both `Academic Setup & Batches` and `Students & Faculty Directory` onto `ServerSetup.tsx`.
3. **Unreachable Dead Modules, Routes, Assets, and Scripts:**
   Zero-caller dead artifacts include `cms-integration-review.txt` (`662` L) and `cms-review.txt` (`1,789` L) in the repo root, `public/images/classroom_hero.jpg` (`841,797` B), `src/styles/tokens.ts` (`151` L), `src/components/dashboard/BatchesModule.tsx` (`342` L), `src/lib/studyMaterialDownload.ts` (`75` L), `src/app/api/admin/developers/route.ts` + `src/lib/cms/provision.ts`, duplicate route `src/app/developer/page.tsx` (`/cms`), `account_invitations` SQL table + `18` unused Drizzle schema aliases, `6` broken/obsolete scripts in `scratch/`, `5` unreferenced scripts in `scripts/`, and broken/stale `npm` scripts (`compare-dashboard-regression.mjs` importing missing `sharp`, `verify-auth-profile-browser.mjs`, `db-test-phase-a.ts`).
4. **Verified Functional Bugs Found Inside Existing Modules:**
   - `EnquirySection.tsx:652,701` renders double asterisks (`"Student Full Name * *"`) and initializes `targetClass` to `"Class IX-X"` absent from `classOptions`.
   - `HeroGallery.tsx:266-267` combines Next.js 16 conflicting `<Image preload>` and `loading` attributes on multiple tiles.
   - `src/app/faq/page.tsx:101-132` drifted from `DemoPageClientGate.tsx`, omitting `.faq-item`/`.faq-chevron`/`.faq-answer` classes and `aria-hidden="true"`, disabling smooth accordion animation in production SSR.
   - `Button.tsx` & `Card.tsx` inline styles silently override non-`!important` `:hover` rules in `globals.css`.
   - `AGENTS.md` locks `#2F4156`/`#567B8D`/`#C8D9E6`/`#F5F0EB` and cites outdated `docs/CONTEXT.md`, while live CSS/defaults use Limestone/Brick/Sage (`#F6F2EA`, `#A0523D`, `#8E9382`, `#2C241E`), leaving `CmsSyncPanel.tsx` as the sole Navy/Teal holdover.
   - `drizzle/meta/` snapshots stop at `0009_snapshot.json` while `_journal.json` lists `0010..0013` and schema files omit 7 `CHECK` constraints (`db:generate` drift risk).
   - 5 API routes return `503` instead of `400` on invalid JSON/oversized request bodies (`readJsonBounded` catch gap), and `/api/fees/qr` triggers the full 10-query `readFees()` loader just to read one obligation's balance and payee.

---

## 3. Audit Report Index

| Report | Contents |
|---|---|
| [01_REPOSITORY_INVENTORY.md](./01_REPOSITORY_INVENTORY.md) | Directory metrics, file/line/byte sums, top 30 largest files, tracked vs untracked inventory |
| [02_UNUSED_AND_DUPLICATE_FILES.md](./02_UNUSED_AND_DUPLICATE_FILES.md) | Evidence-backed dead files, unused symbols (`src=0`), duplicate implementations, Phase 2 classifications |
| [03_CMS_ARCHITECTURE_AUDIT.md](./03_CMS_ARCHITECTURE_AUDIT.md) | 67-file CMS trace, 5-layer duplication matrix, offline-clone rules, Current vs Proposed diagrams |
| [04_FOUR_PORTAL_AUDIT.md](./04_FOUR_PORTAL_AUDIT.md) | Admin/Teacher/Student/Parent parity, `DashboardShell` & `DirectoryModule` teardown, `src/lib/auth/` audit |
| [05_PUBLIC_WEBSITE_AND_DESIGN_AUDIT.md](./05_PUBLIC_WEBSITE_AND_DESIGN_AUDIT.md) | Landing components, CSS/tokens pruning, Next.js 16 issues, hover/FAQ/Enquiry bugs, GSAP evaluation |
| [06_BACKEND_DATABASE_AND_API_AUDIT.md](./06_BACKEND_DATABASE_AND_API_AUDIT.md) | All 34 API routes, query/tx bugs, error/auth inconsistencies, 14 schema files & Drizzle snapshot drift |
| [07_DEPENDENCY_AND_SCRIPT_AUDIT.md](./07_DEPENDENCY_AND_SCRIPT_AUDIT.md) | `package.json` vs `package-lock.json`, 22 packages, all 53 `scripts/`, `scratch/`, 24 `docs/`, `qa-output/` |
| [08_PERFORMANCE_AND_MAINTAINABILITY.md](./08_PERFORMANCE_AND_MAINTAINABILITY.md) | Bundle/query hotspots, `useDemoStorage` vs SSR overhead, concrete complexity & line-reduction targets |
| [09_SAFE_CLEANUP_ROADMAP.md](./09_SAFE_CLEANUP_ROADMAP.md) | Phased `P0`-`P3` cleanup waves, explicit prerequisites, verification gates after every wave |
| [10_FILE_ACTION_MATRIX.csv](./10_FILE_ACTION_MATRIX.csv) | Complete 373-file decision matrix with line counts, inbound refs, action, priority, risk, and evidence |
