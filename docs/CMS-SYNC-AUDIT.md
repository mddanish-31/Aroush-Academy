# Aroush Academy - CMS to Source Code Synchronization Audit

Date: 2026-12-13
Branch: `frontend-redesign`
Scope: Phase 1 audit of the CMS draft/publish pipeline, database schema, revisions, media storage, hydration/validation, public content consumers, local development startup, and synchronization gaps.

---

## 1. Existing CMS Architecture

### Database Layer (`src/db/schema/cms.ts`, `src/db/schema/config.ts`, `src/db/index.ts`)
- `cms_documents` (`src/db/schema/cms.ts:4-11`): Single primary document keyed by `key = "website"` holding separate `draft` and `published` `jsonb` columns, monotonic `version` and `published_version` integers, and `updated_at`.
- `cms_revisions` (`cms.ts:13-25`): Immutable history rows storing `version`, `action` (`save`, `publish`, `rollback`), full `snapshot` JSON, `performed_by_id`, and `created_at`.
- `cms_pages` (`cms.ts:27-49`): System (`faq`, `privacy`, `terms`) and custom CMS pages keyed by unique `slug` with `status` (`draft` | `published`), `sections`, `seo`, `show_in_nav`, and `nav_group_id`.
- `cms_media_assets` (`cms.ts:51-68`): Binary image storage table storing up to 2 MB assets directly inside PostgreSQL via `data_base64` (`text`), served publicly via `GET /api/media/[id]`.
- `settings` (`src/db/schema/config.ts:18-30`): Key-value `jsonb` table suitable for storing server-side sync status without destructive migrations.

### Save, Publish, Rollback, & Read Lifecycle (`src/lib/cms/store.ts`)
- `saveCmsDraft(value, expectedVersion, actor)` (`store.ts:133-166`): Runs `hydrateCmsContent()` and `validateCmsContent()`, enforces optimistic version concurrency (`FOR UPDATE`), writes updated `draft` and increments `version` (keeping `published` and `published_version` untouched), appends a `save` row to `cms_revisions`, and records `cms_draft_saved` in `audit_logs`.
- `publishCms(expectedVersion, actor)` (`store.ts:168-195`): Locks `cms_documents`, checks `current.version === expectedVersion`, re-hydrates and validates `current.draft`, copies `draft` into `published`, sets `version = next` and `published_version = next`, inserts a `publish` revision and `cms_published` audit entry inside the PostgreSQL transaction, then calls `revalidatePublicSite()`.
- `rollbackCms(revisionId, expectedVersion, actor)` (`store.ts:197-226`): Validates `revisionId` UUID and optimistic version, re-hydrates and validates `revision.snapshot`, updates both `draft` and `published` cleanly, logs `rollback` + `cms_rolled_back`, and revalidates.
- `readPublishedCms()` (`store.ts:85-105`): Marked with Next.js 16 `"use cache"` and `cacheTag("website-cms")`. Short-circuits to `initialCmsContent` when `!process.env.DATABASE_URL` or `NEXT_PHASE === "phase-production-build"`, queries `cms_documents` with a 7s timeout, runs `hydrateCmsContent()` + `validateCmsContent()`, and returns `initialCmsContent` on missing rows, invalid payloads, or DB errors.
- `revalidatePublicSite()` (`store.ts:62-83`): Invalidates `"website-cms"` and `"website-pages"` tags plus all public, legal, dynamic, sitemap, and portal routes.

### Hydration & Validation (`src/lib/cms/content.ts`, `src/lib/cms/defaults.ts`)
- `initialCmsContent` (`content.ts:41-81`): Assembles static defaults from `src/content/{site,landing,media,index}.ts` and `src/lib/cms/defaults.ts`.
- `hydrateCmsContent(raw)` (`content.ts:182-255`): Deep-merges partial or legacy CMS JSON over `initialCmsContent`, upgrades unmodified legacy section orders and footer column presets, backfills visibility booleans, and preserves explicit user edits.
- `validateCmsContent(value)` (`content.ts:421-523`): Enforces bounded lengths, valid hex design tokens (`contrast.ts`), URL protocol checks (`validImageSource`, `validLink`), unique IDs across dynamic arrays, valid footer config (`validateFooterSiteSettings`), and rating bounds (`1-5`).

### Pages, Media, & Public Content Resolution (`src/lib/cms/pagesStore.ts`, `mediaStore.ts`, `publicContent.ts`)
- `readPublishedPages()` (`pagesStore.ts:58-74`): Uses `"use cache"` + `cacheTag("website-pages")`, merges DB `cms_pages` rows over `DEFAULT_SYSTEM_PAGES`, filters `status === "published"`, and falls back to `DEFAULT_SYSTEM_PAGES` on DB timeout/error.
- `mediaStore.ts` (`lines 24-221`): Validates image magic bytes (`PNG`, `JPEG`, `GIF`, `WEBP`, `ICO`) <= 2 MB, inserts Base64 into `cms_media_assets`, assigns stable URL `/api/media/<uuid>`, logs audit events, and serves raw buffers from `/api/media/[id]/route.ts`.
- `publicContent.ts` (`lines 9-22`): `getPublicCms()`, `getPublicPages()`, and `getPublicPage(slug)` gate DB access on `isCmsDatabaseEnabled()` (`DATABASE_URL` non-empty and `isServerAuthMode()`), otherwise returning `initialCmsContent` / `DEFAULT_SYSTEM_PAGES`.

### Consumers & CMS UI
- **Public App & Portals**: `src/app/layout.tsx` calls `getPublicCms()` and feeds `PublicSiteFrame` (Header, Footer, theme CSS variables) shared across `/`, `/faq`, `/privacy`, `/terms`, `/[slug]`, and authenticated portals (`/dashboard`). `src/app/page.tsx` renders `<WebsiteSections content={content} />` in server mode and `<DemoHomeRenderer initialCms={content} />` in demo mode.
- **API & Auth**: `/api/cms`, `/api/cms/pages`, and `/api/cms/media` are strictly protected by `requireCmsUser()` (`academy-admin` or `developer`) and `sameOrigin()` (`src/app/api/cms/*`).
- **Workspace UI**: `src/components/cms/CmsWorkspace.tsx` coordinates save, publish, rollback, page editing, media uploads, and live draft preview (`/developer/preview`). In demo mode (`NEXT_PUBLIC_AUTH_MODE=demo` and `NODE_ENV !== "production"`), `CmsWorkspace` writes only to browser `localStorage` via `src/lib/cms/demoClient.ts`.

---

## 2. Identified Gaps & Risks

1. **No Generated Source Snapshot on Publish**: When an admin publishes or rolls back CMS content or pages, changes persist only in PostgreSQL (server mode) or browser `localStorage` (demo mode). There is no deterministic `src/generated/cms/` snapshot or manifest committed/exported from published content.
2. **Volatile Fallback to Factory Defaults (`initialCmsContent`)**: When PostgreSQL is unreachable, unseeded, or offline during `npm run dev` startup, `readPublishedCms()` and `readPublishedPages()` discard all previously published institutional customizations and revert directly to factory defaults (`initialCmsContent` / `DEFAULT_SYSTEM_PAGES`).
3. **Uploaded Media Breaks Outside Live Database**: `cms_media_assets` exists solely as `data_base64` rows in PostgreSQL. If the database is temporarily unavailable during local startup or snapshot fallback, `/api/media/[id]` returns `404` and breaks published CMS logos, hero photos, faculty portraits, and footer illustrations.
4. **No Pre-Publish Broken Media Guard**: Publishing content referencing a deleted `/api/media/<uuid>` succeeds silently, producing broken image links on the live website.
5. **No Local Development Startup Reconciliation**: No Next.js `instrumentation.ts` startup hook checks `src/generated/cms/` against PostgreSQL on `npm run dev`, creating silent drift if snapshots or DB states diverge across restarts.
6. **No Version Monotonicity or Concurrency Guard on Export**: Without export locking and version comparisons (`db.publishedVersion` vs `manifest.publishedVersion`), concurrent exports or stale DB reads could overwrite a newer exported snapshot.
7. **No Sync Visibility or Retry Controls in CMS UI**: `CmsWorkspace.tsx` reports `"Published live to website."` / `"Published and synced"` based solely on the DB commit response without checking whether filesystem export or local media mirroring succeeded.
8. **Missing Operator CLI Commands**: No `cms:export`, `cms:sync`, or `cms:sync:verify` scripts exist for manual inspection, CI verification, or clean recovery.

---

## 3. Proposed Architecture

### A. Owned Snapshot Directory (`src/generated/cms/`) & Generated TypeScript Modules (`src/content/generated/`)
- Generate and atomically update only owned files (never overwriting hand-authored `src/content/types.ts`, `enquiry.ts`, `hero.ts`, `site.ts`, `landing.ts`, `media.ts`, `legal.ts`, or `initialCmsContent` baseline defaults):
  - `src/generated/cms/published-content.json`: Validated published `{ schemaVersion, publishedVersion, exportedAt, contentChecksum, pagesChecksum, content, pages }`.
  - `src/generated/cms/sync-manifest.json`: `{ schemaVersion, publishedVersion, exportedAt, contentChecksum, pagesChecksum, pagesCount, mediaCount, mediaVerifiedCount, mediaMissingIds, mediaSyncStatus, exportStatus, lastError }`.
  - `src/content/generated/{index,publishedSite,publishedHero,publishedLanding,publishedMedia,publishedLegal}.ts`: Deterministic generated TypeScript modules exporting `CMS_GENERATED_SOURCE` metadata (`generated: true`, `publishedVersion`, `exportedAt`, `contentChecksum`, `pagesChecksum`, `sourceChecksum`) and typed published content objects.
  - `src/content/index.ts` re-exports the synchronized values from `./generated` (`siteSettings`, `heroContent`, `landingContent`, `MEDIA`, `privacyDoc`, `termsDoc`, `getSiteContent()`, `CMS_GENERATED_SOURCE`, `publishedPages`) while preserving `SiteContent`, `types`, and `enquiry`.

### B. Content-Addressed Local Media Persistence (`.aroush-cms-media/` / `CMS_MEDIA_DIR`)
- Store binary objects outside `public/` and out of TS bundles (`objects/<sha256>.bin`) with per-asset metadata (`assets/<uuid>.json`), eliminating duplicate binaries while keeping `/api/media/<uuid>` URLs identical across DB mode and snapshot fallback.
- On `uploadMediaAsset` / `deleteMediaAsset`, synchronize `.aroush-cms-media/` cleanly; on `GET /api/media/[id]`, read PostgreSQL first (refreshing local mirror cleanly) and fall back cleanly to `.aroush-cms-media/` if DB is unreachable or disabled.
- Pre-publish (`publishCms` / `rollbackCms`): verify all referenced `/api/media/<uuid>` IDs resolve cleanly in DB or local store before publishing.

### C. Post-Commit Export, Lock, Monotonic Version Guard, & DB Sync State (`src/lib/cms/sync/`)
- `src/lib/cms/pagesMapper.ts` and `src/lib/cms/sync/` (`types.ts`, `snapshot.ts`, `mediaSync.ts`, `exportPublished.ts`, `startupSync.ts`, `syncService.ts`).
- Post-commit hooks inside `publishCms()`, `rollbackCms()`, `upsertCmsPage()`, and `deleteCmsPage()` execute serialized exports after PostgreSQL commits successfully. If filesystem export fails, published DB content remains intact and `settings["cms_sync_state"]` records `"failed"` with a sanitized reason and authenticated manual retry (`POST /api/cms/sync`).
- Version guard rejects overwriting a newer valid snapshot on disk with an older DB version (`stale_version`).

### D. Startup Restoration & Safe Fallback (`src/instrumentation.ts`, `store.ts`, `pagesStore.ts`, `publicContent.ts`)
- `src/instrumentation.ts` runs once in Node runtime (`register()`, skipped during `phase-production-build`) to compare valid snapshot vs DB with a short timeout, auto-exporting newer DB publishes, preserving newer snapshots cleanly without overwrite, and falling back smoothly to the validated snapshot during DB outages.
- `readPublishedCms()`, `readPublishedPages()`, `getPublicCms()`, and `getPublicPages()` fall back cleanly through `DB -> Validated Snapshot -> initialCmsContent / DEFAULT_SYSTEM_PAGES` (preserving `initialCmsContent` untouched).

### E. Admin/Developer Sync UI & CLI Scripts
- Add `GET/POST /api/cms/sync` (`requireCmsUser()`, `sameOrigin()`).
- Add `CmsSyncPanel` inside `CmsDashboardTab` + status banner inside `CmsWorkspace` showing Published Version, Last Export Version/Timestamp, Sync Status (`Synced`, `Sync Pending`, `Sync Failed`, `Database Unavailable`, `Snapshot Fallback Active`), Snapshot Up-To-Date flag, Media Sync status, sanitized error, and authenticated `Retry Synchronization` button.
- Add `scripts/cms-sync.ts` backing `npm run cms:export`, `npm run cms:sync`, and `npm run cms:sync:verify`.

---

## 4. Production Deployment Note on Persistent Media Storage

- PostgreSQL (`cms_media_assets`) remains the primary canonical storage for uploaded CMS images, while `.aroush-cms-media/` provides content-addressed local development and snapshot-fallback persistence outside `public/`.
- Ephemeral serverless or container filesystems reset across deployments, so production multi-instance or serverless deployments should pair PostgreSQL / generated repository snapshots with persistent object storage (or commit verified snapshot updates via CI/local export before deployment).
