# 01 - Verification of Remaining REMOVE Candidates

This report re-examines all **33** remaining `REMOVE` candidates from `docs/cleanup-audit/10_FILE_ACTION_MATRIX.csv` (the other 18 of 51 original `REMOVE` rows were already deleted in Phase 2 Wave 0). All evidence below reflects repository-wide exact path, route, import, string, and config checks performed in this read-only audit.

## Summary Counts (33 Remaining Candidates)

| Verified Verdict | Count | Scope / Rationale |
|---|---:|---|
| `REMOVE` | 7 | 5 obsolete historical audit/status docs (zero code dependency) + 2 broken `package.json`-wired scripts (only alongside `package.json` updates) |
| `KEEP` | 19 | 16 protected CMS sync/generated files + 3 active non-server demo CMS gate/client files imported by production routes |
| `MERGE` | 1 | `src/app/developer/page.tsx` must be consolidated onto `/cms` with redirect/route updates, never standalone-deleted |
| `INVESTIGATE` | 6 | 2 protected user untracked `.txt` files + 2 protected Admin/Auth developer provisioning files + 1 dormant CMS-togglable section (`Pricing.tsx`) + 1 localhost CMS DB seed script |

---

## Group A: Confirmed Safe `REMOVE` Documentation & Historical Artifacts (5 Files)

### 1. `docs/audit/contrast-incomplete.md`
- **Current purpose:** Historical Oct 26, 2026 contrast false-positive diagnosis note (`45` lines, `7,028` B).
- **Import/reference evidence:** `0` references across `src/`, `scripts/`, `docs/`, and root configs.
- **Runtime usage evidence:** Documentation-only; references already-deleted `qa-output/qa-dev.txt` and deprecated `#1D1D1F`/`#555558` palette.
- **Dependencies:** None.
- **Risk level:** Low.
- **Recommended action:** `REMOVE`
- **Reason for the decision:** Completely unreferenced and superseded by current contrast verification (`npm run test:contrast`).

### 2. `docs/audit/dashboard-axe.md`
- **Current purpose:** Historical Oct 26, 2026 dashboard axe-core run summary (`30` lines, `2,748` B).
- **Import/reference evidence:** `0` references across `src/`, `scripts/`, `docs/`, and root configs.
- **Runtime usage evidence:** Documentation-only; reads obsolete `qa-output/qa-dev.txt`.
- **Dependencies:** None.
- **Risk level:** Low.
- **Recommended action:** `REMOVE`
- **Reason for the decision:** Unreferenced point-in-time log for deleted test output.

### 3. `docs/audit/RULES.md`
- **Current purpose:** Historical Oct 2026 audit prompt rules targeting `frontend-redesign` branch and `#F5F5F7`/`#007AFF` palette (`19` lines, `3,343` B).
- **Import/reference evidence:** `0` references in code, scripts, or active docs. (Basename substring `RULES` only hit unrelated code tokens like billing rules.)
- **Runtime usage evidence:** Documentation-only; non-runtime.
- **Dependencies:** None (`docs/audit/PROGRESS.md` does not link it).
- **Risk level:** Low.
- **Recommended action:** `REMOVE`
- **Reason for the decision:** Obsolete audit prompt instructions superseded by root `AGENTS.md`.

### 4. `docs/audit/raw/axe-audit-results.json`
- **Current purpose:** Raw Oct 26, 2026 axe-core JSON output (`382` lines, `13,358` B).
- **Import/reference evidence:** Referenced once in `docs/audit/phase-6-cross.md:10`; `0` hits in `src/`, `scripts/`, `package.json`, or `tsconfig.json`.
- **Runtime usage evidence:** Static archive artifact only.
- **Dependencies:** `docs/audit/phase-6-cross.md:10` mentions its filename in prose.
- **Risk level:** Low.
- **Recommended action:** `REMOVE`
- **Reason for the decision:** Raw historical scan artifact; remove together with or after archiving `docs/audit/phase-6-cross.md`.

### 5. `docs/backend/implementation-progress.md`
- **Current purpose:** Point-in-time Nov 15, 2026 status snapshot (`14` lines, `1,594` B) pointing to separate delivery report.
- **Import/reference evidence:** `0` references anywhere in `src/`, `scripts/`, `docs/`, or root configs.
- **Runtime usage evidence:** Documentation-only.
- **Dependencies:** None (`docs/backend/implementation-report-2026-11-15.md` and `docs/audit/FOUR_PORTAL_INTEGRATION_REPORT.md` already supersede it).
- **Risk level:** Low.
- **Recommended action:** `REMOVE`
- **Reason for the decision:** Zero inbound links and superseded by complete backend delivery reports.

---

## Group B: Broken `package.json`-Wired Scripts (`REMOVE` Only With `package.json` Approval) (2 Files)

### 6. `scripts/verify-auth-profile-browser.mjs`
- **Current purpose:** Historical Playwright browser test (`150` lines, `7,351` B) mocking `/api/auth/me` with a synthetic `aroush_session=isolated-fixture` cookie.
- **Import/reference evidence:** Referenced by `package.json:12` (`"test:auth-profiles:browser"`), plus historical prose in `docs/backend/profile-identity.md:35`. `0` hits in `src/` or other `scripts/`.
- **Runtime usage evidence:** Explicitly documented in `docs/backend/profile-identity.md:35` as historical/broken because its fabricated cookie cannot pass SSR `/dashboard` auth guard; replaced by `npm run test:attendance-postgres`.
- **Dependencies:** `package.json:12` (`"test:auth-profiles:browser"`) and `docs/backend/profile-identity.md:21,35`.
- **Risk level:** Low (once `package.json:12` is updated).
- **Recommended action:** `REMOVE` (gated on approval to edit `package.json`)
- **Reason for the decision:** Broken against current server SSR auth, superseded by `test:attendance-postgres`, and cannot be run as an acceptance check. Do not delete without removing `"test:auth-profiles:browser"` from `package.json`.

### 7. `scripts/db-test-phase-a.ts`
- **Current purpose:** Legacy Phase A PostgreSQL schema constraint verification script (`264` lines, `10,776` B).
- **Import/reference evidence:** Referenced by `package.json:33` (`"db:test:phase-a"`); `0` hits in `src/` or other `scripts/`.
- **Runtime usage evidence:** Directly inspected lines `136, 144, 159` execute `INSERT INTO registrations (name, identifier, password_hash, role, status)` without `NOT NULL` columns (`class_id`, `board_id`, `guardian_name`, `guardian_identifier`) declared in `src/db/schema/admissions.ts:16-23`.
- **Dependencies:** `package.json:33` (`"db:test:phase-a"`).
- **Risk level:** Low (once `package.json:33` is updated).
- **Recommended action:** `REMOVE` (gated on approval to edit `package.json`)
- **Reason for the decision:** Script fails against current PostgreSQL schema constraints and is superseded by `db:test:auth`, `db:test:admissions`, and `test:attendance-postgres`.

---

## Group C: User Untracked Files & Protected Domain Items Needing Decisions (`INVESTIGATE`) (6 Files)

### 8. `cms-integration-review.txt`
- **Current purpose:** Pre-existing untracked git diff text dump (`661` lines, `39,526` B) at repository root.
- **Import/reference evidence:** `0` references anywhere in `src/`, `scripts/`, `docs/`, or configs.
- **Runtime usage evidence:** None. Currently open in user workspace metadata (`Other open documents`).
- **Dependencies:** None in code.
- **Risk level:** Low technically; High ownership risk if deleted without user confirmation.
- **Recommended action:** `INVESTIGATE` (Requires Explicit Approval)
- **Reason for the decision:** Explicitly protected under Phase 3 mandatory rule ("Existing user-created untracked files") and open in user's editor. Hold for explicit user confirmation before deleting.

### 9. `cms-review.txt`
- **Current purpose:** Pre-existing untracked git diff text dump (`1,788` lines, `147,972` B) at repository root.
- **Import/reference evidence:** `0` references anywhere in `src/`, `scripts/`, `docs/`, or configs.
- **Runtime usage evidence:** None.
- **Dependencies:** None in code.
- **Risk level:** Low technically; High ownership risk without confirmation.
- **Recommended action:** `INVESTIGATE` (Requires Explicit Approval)
- **Reason for the decision:** Explicitly protected existing user-created untracked file. Require explicit user confirmation to remove.

### 10. `scripts/cms-initial-content.ts`
- **Current purpose:** Standalone one-shot local-DB seed script (`17` lines, `730` B) inserting `cms_documents` row `key: "website"` using `onConflictDoNothing()`.
- **Import/reference evidence:** `0` references in `src/`, `scripts/`, or `package.json`.
- **Runtime usage evidence:** Executable directly via CLI when `DATABASE_URL` points to `localhost`/`127.0.0.1` (checks hostname guard on line 6).
- **Dependencies:** Imports `@/db` (`src/db/index.ts`), `cms_documents` (`src/db/schema/cms.ts`), and `initialCmsContent` (`src/lib/cms/content.ts`).
- **Risk level:** Medium (touches CMS/DB bootstrap workflow).
- **Recommended action:** `INVESTIGATE`
- **Reason for the decision:** Although `saveCmsDraft()` auto-inserts initial row on first save, `scripts/cms-initial-content.ts` safeguards localhost seed automation and touches protected CMS/database seeding. Confirm whether any developer workflow invokes it manually before deletion.

### 11. `src/app/api/admin/developers/route.ts`
- **Current purpose:** Server-only `POST /api/admin/developers` endpoint (`27` lines, `1,689` B) allowing `academy-admin` to provision inactive `developer` user accounts.
- **Import/reference evidence:** `0` `src/` or `scripts/` HTTP callers; mentioned in `docs/audit/FOUR_PORTAL_INTEGRATION_REPORT.md:153,218`.
- **Runtime usage evidence:** Reachable HTTP App Router handler when `isServerAuthMode()` is enabled.
- **Dependencies:** Imports `getCurrentUser`, `isServerAuthMode`, `readJsonBounded`, `sameOrigin`, `provisionDeveloper` (`src/lib/cms/provision.ts`), `CmsError`.
- **Risk level:** High (Authentication, Authorization, Admin Portal protected area).
- **Recommended action:** `INVESTIGATE`
- **Reason for the decision:** Lies in protected Auth/Admin Portal scope. Product owner must decide whether to wire a UI trigger in `ServerAccount.tsx` or formally decommission developer account creation via API.

### 12. `src/lib/cms/provision.ts`
- **Current purpose:** Server-only `provisionDeveloper()` service (`34` lines, `2,383` B) creating inactive developer `users` row, 24-hour SHA-256 `password_reset_tokens` activation token, and `audit_logs` entry.
- **Import/reference evidence:** Imported exclusively by `src/app/api/admin/developers/route.ts:5`.
- **Runtime usage evidence:** Executed only via `POST /api/admin/developers`.
- **Dependencies:** Coupled 1:1 with `src/app/api/admin/developers/route.ts`.
- **Risk level:** High (Authentication & DB user provisioning).
- **Recommended action:** `INVESTIGATE`
- **Reason for the decision:** Lifecycle depends entirely on `src/app/api/admin/developers/route.ts`; retain or remove together with that route after Auth/Admin approval.

### 13. `src/components/landing/Pricing.tsx`
- **Current purpose:** Dormant SaaS pricing tiers UI component (`224` lines, `9,254` B) gated behind `site.featureFlags.showPricing` (`false` by default).
- **Import/reference evidence:** Directly imported by `src/components/landing/WebsiteSections.tsx:14` and rendered at `:70` (`case "pricing": if (site.featureFlags.showPricing) nodes.push(<Pricing key={key} />);`); section `"pricing"` is toggled in `CmsFaqEnquiryEditor.tsx:510-518` and listed in `CmsHomepageOverview.tsx:69-73`.
- **Runtime usage evidence:** Compiles in Next.js production bundle (`WebsiteSections.tsx`), hidden at runtime unless `showPricing` is toggled `true` in CMS.
- **Dependencies:** `WebsiteSections.tsx`, `CmsFaqEnquiryEditor.tsx`, `CmsHomepageOverview.tsx`, `site.featureFlags.showPricing` (`site.ts`, `defaults.ts`, `types.ts`, `published-content.json`).
- **Risk level:** Medium (build failure if removed without updating CMS toggles and `WebsiteSections.tsx`).
- **Recommended action:** `INVESTIGATE`
- **Reason for the decision:** False positive for standalone deletion; requires coordinated removal/deprecation of `"pricing"` / `showPricing` across `WebsiteSections` and CMS editors with user/CMS approval.

---

## Group D: Route Consolidation Candidate Reclassified to `MERGE` (1 File)

### 14. `src/app/developer/page.tsx`
- **Current purpose:** Dedicated CMS route (`30` lines, `879` B) checking `developer` / `academy-admin` role and rendering `<CmsWorkspace />` (nearly identical to `src/app/cms/page.tsx`).
- **Import/reference evidence:** `/developer` route string referenced in `13` code/config/test lines: `src/app/dashboard/page.tsx:24` (`if (user.role === "developer") redirect("/developer")`), `src/lib/auth/authTypes.ts:124`, `src/proxy.ts:12`, `next.config.ts:23`, `src/lib/cms/defaults.ts:114`, `src/lib/cms/store.ts:83-84`, `scripts/verify-cms.ts:285`, plus `/developer/preview` in `CmsWorkspace.tsx:1092`, `CmsFooterManager.tsx:224`, `PublicSiteFrame.tsx:46`.
- **Runtime usage evidence:** Active Next.js App Router destination for logged-in `developer` accounts.
- **Dependencies:** `dashboard/page.tsx`, `authTypes.ts`, `proxy.ts`, `next.config.ts`, `store.ts`, `cms/page.tsx`, `/developer/preview/page.tsx`.
- **Risk level:** High (breaks developer login routing if deleted directly; touches Authentication & CMS).
- **Recommended action:** `MERGE` (consolidate `/developer` onto `/cms` via HTTP redirect / updated role routing after Auth + CMS approval, NOT standalone `REMOVE`).
- **Reason for the decision:** Deleting the page directly breaks post-login routing for `developer` accounts; must be consolidated cleanly onto `/cms`.

---

## Group E: Active Demo CMS Modules (`KEEP` Pending Explicit Demo-CMS Retirement Approval) (3 Files)

### 15. `src/components/landing/DemoHomeRenderer.tsx`
- **Current purpose:** Client wrapper (`26` lines, `812` B) rendering `<WebsiteSections />` synchronized with `localStorage` via `readDemoPublishedCms()` and storage events.
- **Import/reference evidence:** Directly imported and rendered by `src/app/page.tsx:4,17`.
- **Runtime usage evidence:** Executes whenever `!isServerAuthMode()` on `/`.
- **Dependencies:** `src/app/page.tsx`, `src/lib/cms/demoClient.ts`, `WebsiteSections.tsx`.
- **Risk level:** Medium (breaks `src/app/page.tsx` build if deleted directly, and removes non-server CMS preview on `/`).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Actively imported by `src/app/page.tsx`; only removable alongside an approved decision to retire Demo CMS completely.

### 16. `src/components/common/DemoPageClientGate.tsx`
- **Current purpose:** Client gate (`208` lines, `7,183` B) rendering `localStorage` CMS pages and FAQs outside server mode (`DemoPageClientGate`, `DemoFaqClientGate`).
- **Import/reference evidence:** Actively imported by `src/app/faq/page.tsx:4`, `src/app/privacy/page.tsx:4`, `src/app/terms/page.tsx:4`, `src/app/[slug]/page.tsx:5`, and scanned by `scripts/verify-cms.ts:374`.
- **Runtime usage evidence:** Executed on `/faq`, `/privacy`, `/terms`, and `/[slug]` when `!isServerAuthMode()`.
- **Dependencies:** `4` Next.js App Router pages, `demoClient.ts`, `CmsPageRenderer.tsx`, `verify-cms.ts`.
- **Risk level:** Medium (breaks 4 App Router pages on standalone deletion).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Active dependency of 4 App Router pages and CMS verification tests.

### 17. `src/lib/cms/demoClient.ts`
- **Current purpose:** Browser `localStorage` implementation (`325` lines, `10,228` B) of CMS draft/publish, pages, media uploads, enquiries, and audit events for demo/preview mode.
- **Import/reference evidence:** Imported by `6` files (`CmsWorkspace.tsx:47`, `CmsAccountTab.tsx:6`, `DemoPageClientGate.tsx:7`, `PublicSiteFrame.tsx:13`, `DemoHomeRenderer.tsx:5`, `src/content/enquiry.ts:2`) plus `scripts/verify-cms.ts:379`.
- **Runtime usage evidence:** Active runtime engine for non-server CMS preview/testing across `/cms`, `/`, `/faq`, `/privacy`, `/terms`, `/[slug]`, and public enquiry demo submissions.
- **Dependencies:** All 6 `src/` consumers + `verify-cms.ts`.
- **Risk level:** High (touches CMS + Auth preview separation).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Heavily imported active subsystem for `!isServerAuthMode()`. Retiring it requires a dedicated cross-cutting CMS/demo-retirement approval.

---

## Group F: Protected CMS Synchronization & Generated Source Architecture (`KEEP` Under Phase 3 Rules) (16 Files)

None of the following 16 files are orphaned or dead in the current codebase, and all 16 belong to the **protected CMS synchronization architecture**:

### 18. `src/instrumentation.ts` (`6` lines, `197` B)
- **Current purpose:** Next.js App Router `register()` hook running `runCmsStartupSync()` on server startup.
- **Import/reference evidence:** `0` `@/` imports (framework-invoked by Next.js convention); imports `@/lib/cms/sync/startupSync`.
- **Runtime usage evidence:** Invoked automatically by Next.js runtime on boot.
- **Dependencies:** `src/lib/cms/sync/startupSync.ts`.
- **Risk level:** High (Protected CMS startup sync).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Protected CMS synchronization entry point loaded by Next.js convention.

### 19-24. `src/lib/cms/sync/` Core Modules (`6` files)
- `src/lib/cms/sync/exportPublished.ts` (`296` lines, `9,547` B): Imported by `syncService.ts`.
- `src/lib/cms/sync/mediaSync.ts` (`259` lines, `8,170` B): Imported by `mediaStore.ts:6`, `exportPublished.ts`, `snapshot.ts`, `syncService.ts`, `sync/types.ts`, `scripts/cms-sync.ts`, `scripts/verify-cms-sync.mjs`.
- `src/lib/cms/sync/sourceExport.ts` (`316` lines, `11,209` B): Imported by `CmsSyncPanel.tsx`, `exportPublished.ts`, `syncService.ts`, `sync/types.ts`, `scripts/cms-sync.ts`, `scripts/verify-cms-sync.mjs`.
- `src/lib/cms/sync/startupSync.ts` (`79` lines, `3,021` B): Imported by `src/instrumentation.ts:3`.
- `src/lib/cms/sync/syncService.ts` (`559` lines, `20,588` B): Imported by `src/app/api/cms/sync/route.ts:6`, `pagesStore.ts:12`, `store.ts:10`, `startupSync.ts:3`, `scripts/cms-sync.ts:6`.
- `src/lib/cms/sync/types.ts` (`78` lines, `2,042` B): Type contracts imported by `CmsWorkspace.tsx:28`, `CmsDashboardTab.tsx:13`, `CmsSyncPanel.tsx:5`, `exportPublished.ts`, `mediaSync.ts`, `sourceExport.ts`, `syncService.ts`.
- **Runtime usage evidence:** Active runtime + CLI (`cms:sync`, `cms:export`, `cms:sync:verify`) + integration suite (`test:cms-sync`) pipeline.
- **Risk level:** High (Protected CMS synchronization pipeline).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Protected CMS synchronization architecture; all 6 modules are actively wired into CMS publish, media upload, CLI export, and verification scripts.

### 25-30. `src/content/generated/*.ts` (`6` files)
- `src/content/generated/index.ts` (`27` lines, `978` B)
- `src/content/generated/publishedHero.ts` (`101` lines, `4,093` B)
- `src/content/generated/publishedLanding.ts` (`450` lines, `17,522` B)
- `src/content/generated/publishedLegal.ts` (`215` lines, `11,052` B)
- `src/content/generated/publishedMedia.ts` (`160` lines, `6,543` B)
- `src/content/generated/publishedSite.ts` (`315` lines, `9,194` B)
- **Import/reference evidence:** `src/content/index.ts:10` imports directly from `./generated`; `sourceExport.ts` writes and checksum-verifies all 6 files; `scripts/verify-cms-sync.mjs:388,843` asserts their checksum integrity via `cms:sync:verify`. (Note: matches in `PublicSiteFrame.tsx` / `DigitalIdCard.tsx` were substring hits on `usePublishedSite`, NOT direct imports of `publishedSite.ts`.)
- **Risk level:** High (breaks `src/content/index.ts` and `cms:sync:verify` if removed alone; protected CMS sync output).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Protected CMS generated source layer actively imported by `src/content/index.ts` and verified by `npm run cms:sync:verify`.

### 31. `src/generated/cms/sync-manifest.json` (`14` lines, `441` B)
- **Current purpose:** Metadata checksum manifest accompanying `published-content.json`.
- **Import/reference evidence:** Read and verified directly by `src/lib/cms/sync/snapshot.ts:22-23`.
- **Risk level:** High (Protected CMS sync validation).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Required by active `snapshot.ts` validation (`npm run cms:sync:verify`).

### 32. `src/app/api/cms/sync/route.ts` (`61` lines, `1,821` B)
- **Current purpose:** Authenticated `GET` and `POST` `/api/cms/sync` endpoint returning `CmsSyncReport` and retrying sync.
- **Import/reference evidence:** Fetched by `CmsWorkspace.tsx:261,597` and tested extensively by `scripts/verify-cms-sync.mjs:541,733-752`.
- **Risk level:** High (Protected CMS API).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Actively called by CMS workspace UI and tested by `verify-cms-sync.mjs`.

### 33. `src/components/cms/sections/CmsSyncPanel.tsx` (`246` lines, `9,107` B)
- **Current purpose:** CMS Overview status card displaying database vs snapshot version parity, media verification, and Retry Sync trigger.
- **Import/reference evidence:** Imported and rendered in `src/components/cms/sections/CmsDashboardTab.tsx:15,155`.
- **Risk level:** High (Protected CMS UI).
- **Recommended action:** `KEEP`
- **Reason for the decision:** Actively rendered inside the CMS dashboard and protected under CMS synchronization architecture.
