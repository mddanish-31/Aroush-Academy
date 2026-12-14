# 07 - CMS and Public Website Audit

Baseline commit: `64a6963 refactor(cms): consolidate color token grid`.

## 1. Wave 1 and Wave 2B Regression Verification

All checked fixes remain intact at `64a6963` (source inspection this session):

| Change | Evidence | Status |
|---|---|---|
| Wave 1: `EnquirySection.tsx` duplicate asterisk | `requiredLabel()` helper at line 23; applied at lines 657, 706, 763 | Intact |
| Wave 1: `HeroGallery.tsx` Image `preload` + `loading` conflict | Line 266 keeps only `loading={!isClone && index < 2 ? "eager" : "lazy"}` (no `preload` found) | Intact |
| Wave 1: `/faq` accordion classes | `src/app/faq/page.tsx:103,125,128` have `.faq-item`, `aria-hidden="true" className="faq-chevron"`, `.faq-answer` | Intact |
| Wave 1: `Button.tsx` and `Card.tsx` classes | `Button.tsx:83,94` use `btn-${variant}`; `Card.tsx:38` uses `surface-card` | Intact |
| Wave 1: `readJsonRecord` and `/api/fees/qr` | Verified by `npm run test:safety` and `npm run test:fees` (exit 0 this session) | Intact |
| Wave 2B: `CmsColorTokenGrid` | `src/components/cms/CmsPrimitives.tsx:466-557` shared by `CmsFooterDesignPanel.tsx:57-65` and `CmsDesignTab.tsx:300-308` | Intact and independent |

Independence check on `CmsColorTokenGrid`:
- Footer design (`CmsFooterDesignPanel.tsx:10-20,48,57-65`) owns `FOOTER_COLOR_FIELDS`, `contrastChecks`, `patchDesign`, `"Reset Terracotta Palette"` (`onChange({ ...DEFAULT_FOOTER_DESIGN })`), `contrastTitle="Footer Contrast Readability Check (WCAG AA 4.5:1)"`, `contrastSurfaceColor="var(--brand-limestone-light)"`, and its three footer select controls (`typography`, `spacing`, `alignment`).
- Site design (`CmsDesignTab.tsx:281-308`) owns `COLOR_FIELDS`, `contrastChecks`, `setDesign`, `"Reset Default Palette"` (`setDesign(DEFAULT_DESIGN_TOKENS)` including font tokens), `contrastTitle="WCAG AA Readability Check"`, `contrastSurfaceColor="var(--color-surface)"`, media library UI, and typography card.
- Zero shared mutable state between the two consumers. `verify-cms.ts` exited 0 this session, including zero em/en dash, zero emoji, and zero comment checks for all three files.

## 2. CMS Workflow Coverage

| Area | Primary files | API | Status |
|---|---|---|---|
| Page management | `CmsPagesManager.tsx`, `src/lib/cms/pagesStore.ts` | `/api/cms/pages` | Connected (see CMS-03, CMS-04) |
| Draft and publish | `CmsWorkspace.tsx`, `src/lib/cms/store.ts` | `/api/cms` | Connected (`FOR UPDATE` + version lock) |
| Preview | `src/app/developer/preview/page.tsx`, `PreviewChromeSync.tsx` | client + server | Partially verified (preview page not inspected line by line) |
| Navigation and footer | `CmsNavigationManager.tsx`, `CmsFooterManager.tsx`, `CmsFooterDesignPanel.tsx` | `/api/cms` | Connected; footer visibility matrix passes in `verify-cms.ts` |
| Design tokens and typography | `CmsDesignTab.tsx`, `CmsPrimitives.tsx`, `src/lib/cms/themeVars.ts` | `/api/cms` | Connected |
| Media library | `CmsDesignTab.tsx`, `src/lib/cms/mediaStore.ts` | `/api/cms/media`, `/api/media/[id]` | Connected (see CMS-05, CMS-06, SEC-03) |
| Hero, gallery, FAQ, sections | `CmsHomepageTab.tsx`, editors | `/api/cms` | Connected; `verify-cms.ts` passed |
| SEO and metadata | `CmsSeoSettingsTab.tsx`, `src/app/robots.ts`, `src/app/sitemap.ts` | `/api/cms` | Connected (see CMS-07) |
| Generated snapshot and sync | `src/generated/cms/`, `src/content/generated/`, `src/lib/cms/sync/*`, `src/instrumentation.ts` | `/api/cms/sync` | Verified offline (`cms:sync:verify` exited 0, v13, `snapshot_fallback`, `dbAvailable: false`) |
| Offline fallback | `src/lib/cms/sync/snapshot.ts`, `src/lib/cms/publicContent.ts` | none | Verified offline |
| Permissions and audit | `src/lib/cms/access.ts`, `audit_logs` | `requireCmsUser()` | Connected (`academy-admin` and `developer`) |

## 3. Findings

### CMS-01 `getCmsSyncReport` loads up to 200 media blobs from DB and discards them
- File: `src/lib/cms/sync/syncService.ts:75,110-158,390,405`.
- Evidence: `getCmsSyncReport` calls `loadDatabaseSnapshotSource(7000)` (`:405`), which builds `missingLocalMedia` (`:110-158`) including media binaries. Source structure matches the prior audit note in `docs/cleanup-audit/03_CMS_ARCHITECTURE_AUDIT.md:57`.
- Severity: High (memory and latency on CMS load). Confidence: Likely (full function body lines 390-440 not re-read in this session).
- Fix: add a metadata-only query mode when only sync status is requested. Do not change sync architecture without approval.

### CMS-02 Footer auto-upgrade uses key-order-sensitive `JSON.stringify`
- File: `src/lib/cms/content.ts:201-202`.
- Evidence: `LEGACY_FOOTER_COLUMN_PRESETS.some((preset) => JSON.stringify(rawFooterCols) === JSON.stringify(preset))`. PostgreSQL `jsonb` reorders object keys, so legacy presets can fail to match.
- Severity: Medium. Confidence: Confirmed (line 201-202 read this session).
- Impact: legacy v13 footer snapshot can retain old column structure.
- Fix: canonical key-sorted comparison helper.

### CMS-03 `pagesStore.ts` runs identical sync branch on drafts and lacks optimistic lock
- File: `src/lib/cms/pagesStore.ts:207-208` (both ternary branches call `syncPublishedFromDatabase({ actor, auditAction: "cms_page_sync" })`).
- Additional gaps (reported by Backend API auditor): `upsertCmsPage` lacks `FOR UPDATE`/version lock; `PATCH` upserts by slug so renaming creates a duplicate; `DELETE` returns 400 on missing page instead of 404.
- Severity: Medium. Confidence: Confirmed for `:207-208`; Likely for locking/slug details.
- Fix: sync only on publish/unpublish/delete, add version check, update by `id`, return 404 when absent.

### CMS-04 `/cms` and `/developer` treat DB outages as unauthenticated
- Files: `src/app/cms/page.tsx:17-18`, `src/app/developer/page.tsx:16-17`.
- Evidence: `getCurrentUser().catch(() => null); if (!user) redirect("/login");`. Contrast `src/app/dashboard/page.tsx:18-22`, which renders an alert on DB failure.
- Severity: Medium. Confidence: Confirmed.
- Impact: signed-in admins/developers are bounced to `/login` during transient DB timeouts.
- Fix: catch DB errors and render an alert instead of redirecting.

### CMS-05 `updateMediaAssetMeta` is not transactional; `deleteMediaAsset` skips reference check
- File: `src/lib/cms/mediaStore.ts:163,221`. (Only `uploadMediaAsset` at `:110` and `deleteMediaAsset` at `:227` showed `db.transaction` in this session's grep.)
- Severity: Medium. Confidence: Confirmed for missing transaction on `updateMediaAssetMeta`; Likely for reference check (body not re-read in full).
- Impact: audit row can diverge from metadata update; deleting a referenced image breaks published pages.

### CMS-06 Unbounded `request.formData()` on CMS media upload
- File: `src/app/api/cms/media/route.ts:29`.
- Severity: High. Confidence: Confirmed. See SEC-03.

### CMS-07 `robots.ts` and `/activate` metadata inconsistencies
- `src/app/robots.ts:20` builds sitemap URL with `getAbsoluteUrl("/sitemap.xml")` (static site URL helper) instead of CMS `seo.canonicalBaseUrl` (`sitemap.ts` reads `getPublicPages`).
- `src/app/activate/page.tsx:1` is `"use client"`, so it cannot export `metadata` (`robots: noindex`).
- Severity: Low. Confidence: Confirmed.

### CMS-08 Homepage forces dynamic rendering on every request
- File: `src/app/page.tsx:10` calls `await connection()`.
- Severity: Low (performance). Confidence: Confirmed.
- Impact: bypasses Cache Components prerendering on `/`. Note: intentional if live maintenance gate or demo mode switch requires per-request reads.

### CMS-09 Brand casing, cookie key typo, and palette drift vs `AGENTS.md`
- `src/content/site.ts:4,18,76` use `"ArousH Academy"` / `"Why ArousH"`.
- `src/components/common/CookieConsent.tsx:7` uses `"aroushh_cookie_preferences_v1"` (double `h`).
- `src/app/globals.css:4-29` implements Limestone (`#F6F2EA`), Brick (`#A0523D`), Sage (`#8E9382`), Ink (`#2C241E`), while `AGENTS.md:18` lists Navy (`#2F4156`), Teal (`#567B8D`), Sky Blue (`#C8D9E6`), Beige (`#F5F0EB`). `src/components/cms/sections/CmsSyncPanel.tsx:14,20,38` still uses `#2F4156`.
- `src/app/globals.css:1364,1433` style `.aroush-footer-cta` and `.aroush-footer-badge` (documented pill styling vs `AGENTS.md` non-pill rule).
- Severity: Low. Confidence: Confirmed for all cited lines.
- Fix: align `AGENTS.md` with the approved production palette or update holdover `CmsSyncPanel.tsx`; renaming the cookie key needs a one-time read fallback.

### CMS-10 Duplicate `/developer` route and dead `POST /api/admin/developers`
- `src/app/developer/page.tsx` renders the same `CmsWorkspace` as `src/app/cms/page.tsx`.
- `src/app/api/admin/developers/route.ts` has no UI caller (per delegated API audit).
- Severity: Low. Confidence: Confirmed for duplicate route; Likely for zero callers.

### CMS-11 Runtime filesystem writes in `startupSync` and `syncService`
- `src/instrumentation.ts:1-6` invokes `runCmsStartupSync()` on boot.
- On read-only serverless hosts, runtime writes into `src/generated/cms/` or `.aroush-cms-media/` will fail (`EROFS`).
- Severity: Medium (deployment risk). Confidence: Confirmed (boot hook); deployment target Needs runtime verification.
