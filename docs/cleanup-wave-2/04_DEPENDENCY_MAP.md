# 04 - Cleanup Dependency Map

This map documents every cross-file, package, route, test, and framework dependency across the audited `REMOVE`, `MERGE`, and related `SIMPLIFY` candidates so nothing is ever removed out of order.

## 1. Script & `package.json` Dependencies

- `scripts/verify-auth-profile-browser.mjs` <-- **`package.json:12`** (`"test:auth-profiles:browser"`) & `docs/backend/profile-identity.md:21,35`
  - Must update `package.json` and historical doc reference together with removing the broken script.
- `scripts/db-test-phase-a.ts` <-- **`package.json:33`** (`"db:test:phase-a"`)
  - Must remove `"db:test:phase-a"` from `package.json` cleanly when deleting this schema-incompatible script.
- `scripts/verify-safety.mjs` --> `src/lib/auth/requestSafety.ts` & `next/server`
  - Unreferenced in `package.json`; requires `--import tsx` (bare `node scripts/verify-safety.mjs` throws `ERR_MODULE_NOT_FOUND` on `next/server`).
- `scripts/cms-sync-driver.mjs` <-- `scripts/cms-sync-http.mjs:3` <-- `scripts/verify-cms-sync.mjs:112,121,252` (`package.json:46` `"test:cms-sync"`)
- `scripts/attendance-integration/configure-driver.mjs` <-- `scripts/attendance-integration/http-server.mjs:3` <-- `scripts/attendance-integration/server.mjs:49,67` <-- `scripts/verify-attendance-postgres.mjs` (`package.json:15` `"test:attendance-postgres"`)
  - Merging `cms-sync-driver` / `cms-sync-http` with `attendance-integration/` helpers creates shared coupling between `"test:cms-sync"` and `"test:attendance-postgres"`.
- `@axe-core/playwright` (`package.json:61`) <-- `scripts/qa-browser.mjs:2` (`"qa:browser"`)
  - Removing `@axe-core/playwright` is only possible if `qa-browser.mjs` axe audit checks are retired.

## 2. Historical Audit Docs Dependency Graph

- `docs/audit/PROGRESS.md:3-9` --> links `docs/audit/phase-0-inventory.md` through `phase-6-cross.md`
- `docs/audit/phase-6-cross.md:10` --> references `docs/audit/raw/axe-audit-results.json`
  - **Rule:** Archive/merge `phase-0..6` and update `PROGRESS.md` in the same step as deleting `docs/audit/raw/axe-audit-results.json`; `contrast-incomplete.md`, `dashboard-axe.md`, `RULES.md`, and `docs/backend/implementation-progress.md` have zero incoming links and can be removed independently.

## 3. CMS Sync, Generated Source, Demo CMS & Developer Route Graph (Protected Coupling)

All of the following form ONE tightly coupled graph inside the protected CMS subsystem:

```text
Next.js boot -> src/instrumentation.ts -> src/lib/cms/sync/startupSync.ts -> syncService.ts
                                                                                 ^
/api/cms/sync/route.ts ------> syncService.ts <---- store.ts & pagesStore.ts     |
CmsWorkspace.tsx ------------> /api/cms/sync + demoClient.ts                     |
CmsDashboardTab.tsx ---------> CmsSyncPanel.tsx ----> sourceExport.ts            |
scripts/cms-sync.ts ---------> mediaSync.ts + sourceExport.ts + syncService.ts   |
scripts/verify-cms-sync.mjs -> snapshot.ts + sourceExport.ts + mediaSync.ts + src/content/generated/* + /api/cms/sync
src/content/index.ts --------> src/content/generated/index.ts (published*)
snapshot.ts -----------------> src/generated/cms/sync-manifest.json + mediaSync.ts
mediaStore.ts ---------------> mediaSync.ts
```

- **Critical dependency constraints:**
  - `src/content/index.ts:10` reads directly from `src/content/generated/index.ts`. Deleting `src/content/generated/*` requires rewriting `src/content/index.ts` AND `scripts/cms-sync.ts` AND `scripts/verify-cms-sync.mjs` AND `sourceExport.ts` simultaneously.
  - Even unused-in-`src/` exports in `src/content/index.ts` (`getSiteContent`, `CMS_GENERATED_SOURCE`) are directly asserted by `scripts/verify-cms-sync.mjs:393-394`.
  - `demoClient.ts` cannot be deleted while `src/app/page.tsx` -> `DemoHomeRenderer.tsx`, `{faq,privacy,terms,[slug]}/page.tsx` -> `DemoPageClientGate.tsx`, `PublicSiteFrame.tsx`, `CmsWorkspace.tsx`, `CmsAccountTab.tsx`, `src/content/enquiry.ts`, and `scripts/verify-cms.ts:374-379` import them.
  - `CmsFooterDesignPanel.tsx` is directly imported by `CmsFooterManager.tsx:54,1018` AND checked by `scripts/verify-cms.ts:353`. Any UI merge with `CmsDesignTab.tsx` must preserve or update `CmsFooterManager` and `verify-cms.ts`.

## 4. `/developer` Route Consolidation Graph

- `src/app/dashboard/page.tsx:24`: redirects `developer` role -> `/developer`
- `src/lib/auth/authTypes.ts:124`: `ROLE_DEFAULT_ROUTES.developer = "/developer"`
- `src/proxy.ts:12`: protects `/developer` routes when `NEXT_PUBLIC_AUTH_MODE === "server"`
- `next.config.ts:23`: sets `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` on `/developer/:path*`
- `src/lib/cms/defaults.ts:114` & `published-content.json`: `disallowPaths` in `robots.ts` includes `"/developer"`
- `src/lib/cms/store.ts:83-84`: `revalidatePath("/developer")` & `revalidatePath("/developer/preview")`
- `CmsWorkspace.tsx:1092`, `CmsFooterManager.tsx:224`, `PublicSiteFrame.tsx:46`: reference `/developer/preview`
  - **Rule:** `/developer` consolidation requires first updating `dashboard/page.tsx`, `authTypes.ts`, `proxy.ts`, and `store.ts` (replacing `src/app/developer/page.tsx` with a `redirect("/cms")` or removing after route migration). Keep `/developer/preview` (or move/alias it to `/cms/preview` together with updating all 4 preview links).

## 5. Content Baseline & Pricing Graph

- `src/components/landing/Pricing.tsx` <-- `WebsiteSections.tsx:14,70` (`site.featureFlags.showPricing`) <-- `CmsFaqEnquiryEditor.tsx:510-518` + `CmsHomepageOverview.tsx:69` + `site.ts` / `defaults.ts` / `types.ts` / `PricingTier` (`src/types/index.ts:250`).
  - **Rule:** Cannot remove `Pricing.tsx` without removing `"pricing"` switch case in `WebsiteSections.tsx` and the toggle/metadata in CMS editors & schema defaults.
- `src/content/{hero,landing,site}.ts` --> `src/lib/cms/content.ts` <-- `src/lib/cms/defaults.ts` (`DEFAULT_SYSTEM_PAGES` imports `src/content/legal.ts`).
  - `src/lib/cms/defaults.ts` is imported by `27` files across `src/app/` and `src/components/`.

## 6. Auth & Academic Protected Boundaries

- `src/app/api/admin/developers/route.ts` <--> `src/lib/cms/provision.ts` (1:1 pair; touches `users`, `password_reset_tokens`, `audit_logs`).
- `src/app/api/academic/{route,homework/route,materials/route,materials/[id]/download/route}.ts` <-- `ServerMaterialsView.tsx`, `src/lib/academic/{read,materials,access}.ts`, `scripts/attendance-integration/materials-cases.mjs`.
- `src/lib/auth/authGuard.ts` <-- shared across client `loadServerIdentity.ts:1`, client `demoAuthAdapter.ts:14`, and `"server-only"` `profile.ts:5` (coupled across server/client bundle boundary; never merge into `"server-only"` `profile.ts`).
- `src/app/terms/page.tsx` & `src/app/privacy/page.tsx` <-- `sitemap.ts`, `Footer.tsx`, `store.ts`, `scripts/verify-cms.ts`, `DEFAULT_SYSTEM_PAGES` (`defaults.ts`). Both App Router paths (`/terms` and `/privacy`) must remain intact even if internal wrapper logic is extracted into one shared helper.
- `gsap` (`package.json:51`) <-- `FooterIllustration.tsx:4` (protected visual design / animation system; replacing `gsap` requires explicit design + motion verification).
