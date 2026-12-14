# 03 - Static Analysis False Positives & Traps

During Phase 3 re-verification, several files previously flagged in automated/Phase 1 scans as unused (`REMOVE`), redundant (`MERGE`), or zero-reference were found to be active runtime requirements, framework conventions, or unsafe to delete independently. Every candidate below was verified with exact path, framework convention, and runtime usage tracing.

| File Path | Prior / Naive Flag | True Verification Status | Recommended Action |
|---|---|---|---|
| `src/instrumentation.ts` | Zero code imports (`@/` = 0) -> `REMOVE` | Next.js framework convention automatically invokes `register()` at server startup (`startupSync.ts`) | `KEEP` |
| `src/components/landing/Pricing.tsx` | Dormant feature flag (`showPricing: false`) -> `REMOVE` | Actively imported by `WebsiteSections.tsx:14,70` and toggled via `CmsFaqEnquiryEditor.tsx:510-518`; standalone deletion breaks TypeScript & `next build` | `INVESTIGATE` |
| `src/components/common/DemoPageClientGate.tsx` | Demo-only client wrapper -> `REMOVE` | Actively imported by 4 App Router pages (`faq`, `privacy`, `terms`, `[slug]`) and `scripts/verify-cms.ts:374` | `KEEP` |
| `src/components/landing/DemoHomeRenderer.tsx` | Demo-only home wrapper -> `REMOVE` | Actively imported by `src/app/page.tsx:4,17` | `KEEP` |
| `src/lib/cms/demoClient.ts` | Client `localStorage` store -> `REMOVE` | Actively imported by 6 `src/` modules + `scripts/verify-cms.ts:379` for non-server CMS preview | `KEEP` |
| `src/app/developer/page.tsx` | Duplicate of `cms/page.tsx` -> `REMOVE` | `/developer` is routed to by `dashboard/page.tsx:24`, `authTypes.ts:124`, `proxy.ts:12`, `next.config.ts:23`, `store.ts:83`; deleting directly causes 404 after developer login | `MERGE` |
| `src/content/generated/*.ts` (`6` files) & `sync-manifest.json` | Duplicated JSON export -> `REMOVE` | `src/content/index.ts:10` imports `./generated`; `snapshot.ts` reads `sync-manifest.json`; `sourceExport.ts` and `scripts/verify-cms-sync.mjs` enforce checksum parity | `KEEP` (Protected CMS Sync) |
| `src/lib/cms/sync/*`, `/api/cms/sync`, `CmsSyncPanel.tsx` | Sync over-engineering -> `REMOVE` | All actively imported across `store.ts`, `pagesStore.ts`, `mediaStore.ts`, `CmsWorkspace.tsx`, `CmsDashboardTab.tsx`, `cms-sync.ts`, `verify-cms-sync.mjs` | `KEEP` (Protected CMS Sync) |
| `src/lib/auth/authGuard.ts` | Small helper -> `MERGE` into `profile.ts` / `demoAuthAdapter.ts` | `isValidAuthUser()` spans BOTH browser-safe modules (`loadServerIdentity.ts`, `demoAuthAdapter.ts`) AND `"server-only"` `profile.ts`; merging into either breaks bundler isolation or server boundary | `KEEP` |
| `src/lib/cms/publicContent.ts` | Thin 22-line wrapper -> `MERGE` | Intentionally shields 8 SSR routes (`layout`, `page`, `robots`, `sitemap`, `faq`, `privacy`, `terms`, `[slug]`) from `store.ts` vs `pagesStore.ts` vs `snapshot.ts` internals | `KEEP` |
| `scripts/verify-cms.ts` | `0` `package.json` references -> potential orphan | Active 391-line unit/hygiene suite (153 passing assertions covering CMS hydration, contrast, footer visibility, dashes/emojis) | `KEEP` |
| `scripts/verify-safety.mjs` | `0` `package.json` references -> potential orphan | Active boundary security test for `sameOrigin()` and `readJsonBounded()` (`src/lib/auth/requestSafety.ts`); must remain tested and kept | `MERGE` (wire into `package.json`) |
| `scripts/verify-browser-qa-flows.ts` | Overlapping fee/audit assertions -> `MERGE` / delete | Wired in `package.json:23` (`test:browser-qa`), uniquely validates `studyMaterialStorage.ts` visibility and modal CSS overflow constraints (`15/15` passing) | `KEEP` |
| `src/app/api/admin/developers/route.ts` & `src/lib/cms/provision.ts` | `0` runtime HTTP callers -> `REMOVE` | Legitimate Admin/Auth `developer` user provisioning service with SHA-256 activation token & audit log; removing without owner sign-off alters protected Admin/Auth surface | `INVESTIGATE` |
| `cms-integration-review.txt` & `cms-review.txt` | Untracked root `.txt` (`0` code refs) -> `REMOVE` | User-created untracked files (and `cms-integration-review.txt` is currently open in user workspace) protected under Phase 3 rules | `INVESTIGATE` |
| `react-dom` in `package.json` | `0` explicit `src/` imports (`1` deleted `scratch/` script) -> candidate unused dep | Required peer dependency of `next` 16 and React 19 SSR/client hydration | `KEEP` |

## Basename & Substring Search False Hits Found During Audit

Naive filename/basename scans produced misleading matches that required file inspection to rule out:

1. `publishedSite.ts` basename matched `src/components/common/PublicSiteFrame.tsx`, `DigitalIdCard.tsx`, `ExamCertificateModal.tsx`, `FeeReceiptModal.tsx`, and `ServerReceiptsCard.tsx`. Direct inspection confirmed those components import `usePublishedSite` from `@/components/common/PublicSiteFrame` (which imports `@/content`), NOT `@/content/generated/publishedSite`. Only `src/content/index.ts` imports `./generated`.
2. `types.ts` (`src/lib/cms/sync/types.ts`) basename matched 115 files because of `@/content/types`, `@/types`, `./authTypes`, `./profileTypes`, `./attendanceTypes`. Exact `@/lib/cms/sync/types` / `./types` imports occur only inside CMS workspace/dashboard/sync files.
3. `provision.ts` (`src/lib/cms/provision.ts`) basename matched `src/app/api/admin/teachers/route.ts` and `DirectoryModule.tsx` because of `provisionTeacher.ts`. `src/lib/cms/provision.ts` is imported solely by `src/app/api/admin/developers/route.ts:5`.
4. `src/components/ui/{Badge,Button,Card}.tsx` show zero imports inside `src/components/landing/` and `src/components/common/`, which would look "unused" in a landing-only scan, yet they are actively imported 40 times across dashboard and auth components (`Badge`: 10, `Button`: 15, `Card`: 15).
5. `src/content/legal.ts` is not directly imported by `privacy/page.tsx` or `terms/page.tsx` (which use `getPublicPage`), making it look unused if scanning route pages only; in fact, `src/lib/cms/defaults.ts:2` imports `privacyDoc` and `termsDoc` to seed `DEFAULT_SYSTEM_PAGES` across the site.
6. `docs/audit/phase-0-inventory.md` .. `phase-6-cross.md` and `docs/audit/raw/axe-audit-results.json` have zero code imports, yet are indexed in `docs/audit/PROGRESS.md:3-9` and `phase-6-cross.md:10`.
