# 03 - CMS and Content Architecture Audit

- **Audited Surface:** **67 files** spanning `src/lib/cms/` (`14` core files, `2,650`L), `src/lib/cms/sync/` (`7` files, `1,773`L), `src/components/cms/` (`18` files, `7,416`L), `src/content/` (`14` files, `2,597`L including `generated/`), `src/generated/cms/` (`2` files, `1,171`L), `src/app/{api/cms,api/media,cms,developer}/` (`8` files, `386`L), `src/instrumentation.ts` (`7`L), and `scripts/cms*` (`4` files, `210`L).

---

## 1. Current CMS Data Flow and Synchronization Architecture

```text
+--------------------------------------------------------------------------+
|                         CURRENT ARCHITECTURE                             |
|                                                                          |
|  [Admin/Dev UI: CmsWorkspace.tsx (1,316L) at /cms OR /developer]         |
|       |                                              |                   |
|       | (!isServerAuthMode)                          | (Server Mode)     |
|       v                                              v                   |
|  demoClient.ts (326L)                     /api/cms{,/pages,/media,/sync} |
|  (5 localStorage keys +                              |                   |
|   "aroush-cms-updated" event)                        v                   |
|       |                                   Postgres: cms_documents,       |
|       v                                   cms_revisions, cms_pages,      |
|  DemoHomeRenderer &                       cms_media_assets (base64),     |
|  DemoPageClientGate                       settings["cms_sync_state"]     |
|                                                      |                   |
|                                  [On EVERY publish / rollback / upsert]  |
|                                                      v                   |
|                                         syncPublishedFromDatabase()      |
|                                         (runs post-commit runtime writes)|
|                                                      |                   |
|         +--------------------------------------------+-----------+       |
|         |                         |                              |       |
|         v                         v                              v       |
|  .aroush-cms-media/      src/generated/cms/          src/content/generated/
|  (gitignored blobs!)     published-content.json      6 TS files (1,274L) |
|  + SHA-256 GC            + sync-manifest.json        100% clone of JSON! |
|         ^                         |                              |       |
|         |                         v                              v       |
|  mediaStore fallback     readFallbackCmsContent()    src/content/index.ts|
|  + getCmsSyncReport()    (DB timeout / build /       (Default props for  |
|    downloads ALL 200      offline DB clone)           Header/Footer/     |
|    blobs on /api/cms/sync!                           EnquirySection)     |
|                                                                          |
|  + src/instrumentation.ts -> startupSync.ts runs sync check at boot!     |
+--------------------------------------------------------------------------+
```

### Answers to the 12 Architectural Audit Questions

1. **Is the current CMS synchronization architecture unnecessarily complicated?** **Yes.** It runs runtime code generation inside `src/`, runtime dual-format file writes, a 2-layer checksum manifest, a global promise lock, local binary garbage collection inside `.gitignore`, and boot-time database polling, despite the fact that public SSR routes only read Postgres or `published-content.json`.
2. **Are multiple files performing overlapping responsibilities?** **Yes.** All `6` files under `src/content/generated/` (`1,274`L) are a literal 1:1 duplicate of `src/generated/cms/published-content.json` (`1,156`L); `defaults.ts` + `content/{site,hero,landing,legal,media}.ts` form a separate third copy; `demoClient.ts` (`326`L) re-implements the Postgres stores in `localStorage`.
3. **Can the same result be achieved with fewer modules?** **Yes.** Eliminating runtime TS generation, boot startup sync, and gitignored local media mirroring removes `15+` modules (~`3,600+` lines) while keeping every feature.
4. **Are JSON snapshot and generated TypeScript outputs both genuinely required?** **No.** Verified programmatically: `src/content/generated/*` contains zero data differences from `published-content.json`, and **no** public page (`layout.tsx`, `page.tsx`, `faq`, `privacy`, `terms`, `[slug]`, `robots.ts`, `sitemap.ts`) reads `src/content/generated/*` at runtime. They all call `getPublicCms()` / `getPublicPages()`, whose fallback reads `published-content.json` via `snapshot.ts`. With `resolveJsonModule: true` already enabled in `tsconfig.json`, `src/content/index.ts` can read baseline constants or `published-content.json` directly, eliminating `src/content/generated/*.ts` and `sourceExport.ts` completely.
5. **Is startup synchronization necessary?** **No.** `readPublishedCms()` and `readPublishedPages()` already query Neon with a 7s timeout + `"use cache"` and automatically fall back to `readFallbackCmsContent()` (`published-content.json`) if Postgres is disabled or unreachable. Writing files into `src/` at server boot adds startup latency, fails on read-only serverless deployments (`EROFS`), and cannot update an already-compiled Next.js production bundle anyway.
6. **Is local media mirroring necessary for the local-clone workflow?** **No - and it does not even protect fresh clones.** `.aroush-cms-media/` is listed in `.gitignore:46`, so a developer cloning the repo without Neon credentials never receives `.aroush-cms-media/`. Meanwhile, when Neon IS online, `/api/media/[id]` already serves binaries from `cms_media_assets` with `Cache-Control: public, max-age=31536000, immutable`. The local mirror only helps a single machine where Postgres drops after an upload on that same machine, at the cost of `260`L (`mediaSync.ts`) and read amplification.
7. **Are checksums, locks, validation, and integrity verification duplicated?** **Yes.** `contentChecksum`, `pagesChecksum`, and `sourceChecksum` exist across `published-content.json`, `sync-manifest.json`, and `src/content/generated/index.ts` solely to prevent torn multi-file writes. With one single JSON fallback file written only by an explicit developer CLI, `JSON.parse` + existing `hydrateCmsContent()` + `validateCmsContent()` is sufficient.
8. **Are there unnecessary DB queries or repeated hydration/validation operations?** **Yes - two confirmed bugs:**
   - **High-Impact Performance Bug (`src/lib/cms/sync/syncService.ts:109-143,405`):** Every time `CmsWorkspace` opens in server mode (`GET /api/cms/sync`), `getCmsSyncReport(true)` calls `loadDatabaseSnapshotSource(7000)`, which selects `data_base64` for EVERY uncached media asset (up to `200` assets x `2 MB`) into Node memory only for `getCmsSyncReport` to discard `dbSource.missingLocalMedia` completely!
   - **Page Save Waste (`src/lib/cms/pagesStore.ts:140,205-208`):** `upsertCmsPage()` re-validates `initialCmsContent` media references on every page save, then calls `syncPublishedFromDatabase()` in BOTH branches of an identical ternary even when saving a `draft`.
   - **Render-Time Validation (`CmsFooterManager.tsx:143` + `CmsWorkspace.tsx:380,459`):** `validateFooterSiteSettings()` runs on every React render in Footer Manager and twice more on Save/Publish.
9. **Does demo CMS duplicate production CMS logic?** **Yes.** `demoClient.ts` (`326`L) mirrors draft/publish/rollback, pages, media uploads (with browser canvas compression and 5MB quota fallback), enquiries, and audit logs in `localStorage`, requiring dual-branch `if (!serverMode)` paths across `CmsWorkspace.tsx`, `CmsAccountTab.tsx`, `CmsEnquiriesTab.tsx`, `DemoHomeRenderer.tsx`, `DemoPageClientGate.tsx`, and `enquiry.ts`. Note that in production or `NEXT_PUBLIC_AUTH_MODE=server`, `demoClient.ts` never executes.
10. **Which modules are essential for published CMS content to remain available after cloning the repository without Neon credentials?**
    - **Essential (`KEEP` / `SIMPLIFY`):**
      1. `src/generated/cms/published-content.json` (committed canonical published fallback for both website settings/landing content and `cms_pages`).
      2. Minimal validated JSON fallback loader (~45L inside simplified `snapshot.ts`) + `publicContent.ts` + `store.ts` / `pagesStore.ts` fallback catch branch.
      3. `src/content/{hero,landing,media,site,legal,types,index}.ts` + `defaults.ts` + `content.ts` (ultimate structural baseline & schema defaults).
      4. External stock image URLs in `MEDIA` (`images.unsplash.com`). *(If custom uploaded DB binaries must also appear in offline clones without Neon, the explicit CLI exporter can optionally write referenced DB assets into a tracked folder under `public/cms-media/` rather than gitignored `.aroush-cms-media/`.)*
      5. Explicit developer CLI (`scripts/cms-sync.ts` reduced to `npm run cms:export`) run intentionally before commit/deploy.
11. **Which files can be consolidated cleanly?**
    - `src/content/generated/*` (`6` files) -> **REMOVE**
    - `sync-manifest.json`, `sourceExport.ts`, `startupSync.ts`, `src/instrumentation.ts`, `mediaSync.ts`, `syncService.ts`, `exportPublished.ts`, `sync/types.ts`, `/api/cms/sync/route.ts`, `CmsSyncPanel.tsx` -> **REMOVE** (replace with ~45L CLI JSON writer + ~45L reader in `snapshot.ts`)
    - `src/app/developer/page.tsx` -> **REMOVE** (redirect `/developer` to `/cms`)
    - `src/lib/cms/pagesMapper.ts` (`36`L) + `publicContent.ts` (`23`L) -> **MERGE** into `pagesStore.ts` / `store.ts`
    - `src/content/site.ts` + `hero.ts` + `landing.ts` + `defaults.ts` -> **MERGE / RECONCILE** into single baseline module
    - `CmsFooterDesignPanel.tsx` color grid (`:33-123`) + `CmsDesignTab.tsx` (`:281-364`) -> **MERGE** into shared `<CmsColorTokenGrid>` in `CmsPrimitives.tsx`
12. **Which files must remain separate for reliability?**
    - `store.ts` (`cms_documents` & `cms_revisions`), `pagesStore.ts` (`cms_pages`), `mediaStore.ts` (`cms_media_assets` magic-byte check & `/api/media/[id]`), `enquiriesStore.ts` & `enquiryStatus.ts`, `access.ts` (`requireCmsUser`), `themeVars.ts`, `contrast.ts`, and `content.ts` (`hydrateCmsContent` + `validateCmsContent`).

---

## 2. Content Drift Bug Discovered (`hydrateCmsContent` vs v13 Snapshot)

- `src/lib/cms/content.ts:201-203` checks `LEGACY_FOOTER_COLUMN_PRESETS.some((preset) => JSON.stringify(rawFooterCols) === JSON.stringify(preset))` to auto-upgrade old 2-column footers into the 1-column `DEFAULT_FOOTER_COLUMNS`.
- PostgreSQL `jsonb` reorders object keys by length then ASCII (`{id, href, label}`), and `canonicalSort()` sorts alphabetically (`{href, id, label}`), while `LEGACY_DEFAULT_FOOTER_COLUMNS` uses `{id, label, href}`. Therefore `JSON.stringify` **never matches**, leaving `published-content.json` v13 (`lines 188-246`) carrying the legacy 2-column `"Programs"` + `"Academy"` footer!
- Additional drift between `defaults.ts` / `landing.ts` and v13 snapshot: `4` FAQs vs `9` (`DEFAULT_FULL_FAQS`), stripped `programBadge` / `highlights` / `subjects[*].focus`, and divergent `sectionHeaders` titles (`"What We Teach Across Classes & Boards"` vs `"What We Teach"`).

---

## 3. Proposed Simpler CMS Architecture

```text
+--------------------------------------------------------------------------+
|                       PROPOSED SIMPLER ARCHITECTURE                      |
|                                                                          |
|  [Admin/Dev UI: CmsWorkspace.tsx (thin shell + hook) at /cms ONLY]       |
|       |                                                                  |
|       v (/api/cms, /api/cms/pages, /api/cms/media - server auth)         |
|  store.ts / pagesStore.ts / mediaStore.ts  <----->  Neon PostgreSQL      |
|       |                                     (cms_documents/revisions/    |
|       | (Publish / Rollback)                 cms_pages/cms_media_assets) |
|       v                                                                  |
|  revalidatePublicSite()  ["website-cms", "website-pages", routes]        |
|                                                                          |
|  ----------------------------------------------------------------------  |
|  Explicit Dev CLI (run intentionally before git commit / offline work):   |
|  `npm run cms:export` -> pulls published DB doc+pages -> writes ONE file:|
|                          src/generated/cms/published-content.json        |
|  ----------------------------------------------------------------------  |
|                                                                          |
|  Public SSR Read (`readPublishedCms` / `readPublishedPages`):            |
|    1. Postgres (when enabled & reachable, "use cache" + tag)             |
|    2. Fallback: parse & hydrate ONE file: published-content.json (~45L)  |
|    3. Ultimate fallback: single consolidated defaults baseline           |
+--------------------------------------------------------------------------+
```

**CMS Cleanup Impact:**
- **Eliminates:** `src/content/generated/*` (`1,274`L), `src/lib/cms/sync/*` (`1,773`L reduced to ~`90`L), `src/instrumentation.ts` (`7`L), `sync-manifest.json` (`15`L), `/api/cms/sync` (`62`L), `CmsSyncPanel.tsx` (`247`L), `src/app/developer/page.tsx` (`31`L), `demoClient.ts` + demo gates (`560+`L) = **~3,600+ lines removed** with zero loss of production CMS capability and zero serverless read-only filesystem errors.
- **Additional UI Fixes inside `src/components/cms/`:**
  - `CmsPagesManager.tsx`: Either expose inputs for `showInNav`, `navGroupId`, and `seo.ogImageUrl` (already validated in `pagesStore.ts:83-109` & tested in `verify-cms-sync.mjs:763`) or remove those unreachable schema fields; replace hardcoded `setSelectedSlug("faq")` on delete (`:258`).
  - `CmsFooterManager.tsx`: Delete dead `showActions` / `onSaveDraft` / `onPublish` / `onRevertToPublished` props passed as `showActions={false}` by `CmsWorkspace.tsx:1212-1220`.
  - `CmsDashboardTab.tsx`: Drop redundant `pagesCount` prop (`=== pages.length`).
  - `CmsSeoSettingsTab.tsx`: Relocate Revision History out of SEO "General" to top-level workspace Versions UI.
