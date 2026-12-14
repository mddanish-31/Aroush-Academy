# 01 - Candidate A: Terms and Privacy Page Audit

## 1. Files Inspected

- `src/app/terms/page.tsx` (`40` lines, `1,550` B)
- `src/app/privacy/page.tsx` (`40` lines, `1,550` B)
- Related routes & shared components checked: `src/app/[slug]/page.tsx` (`53` lines), `src/app/faq/page.tsx` (`151` lines), `src/components/common/CmsPageRenderer.tsx` (`93` lines), `src/components/common/DemoPageClientGate.tsx` (`208` lines), `src/components/common/MaintenanceView.tsx` (`82` lines), `src/lib/cms/publicContent.ts` (`22` lines), `src/app/sitemap.ts` (`46` lines), `src/lib/cms/defaults.ts` (`DEFAULT_SYSTEM_PAGES`).

## 2. Current Implementation Comparison

Both `src/app/terms/page.tsx` and `src/app/privacy/page.tsx` follow an identical 40-line Server Component pattern:

| Code Block | `src/app/terms/page.tsx` | `src/app/privacy/page.tsx` | Difference |
|---|---|---|---|
| Imports (`L1-L8`) | `Suspense`, `Metadata`, `CmsPageRenderer`, `DemoPageClientGate`, `MaintenanceGate`, `isServerAuthMode`, `DEFAULT_SYSTEM_PAGES`, `getPublicCms`, `getPublicPage` | Identical imports (`L1-L8`) | None |
| `generateMetadata()` (`L10-L18`) | Queries `getPublicPage("terms")`; fallback title `"Terms of Use and Conditions"`, description `"Current portal use information for ArousH Academy."`, `alternates: { canonical: "/terms" }`, conditional `robots: { index: false, follow: false }` | Queries `getPublicPage("privacy")`; fallback title `"Privacy Policy"`, description `"Current privacy notice for the ArousH Academy website and account portal."`, `alternates: { canonical: "/privacy" }`, conditional `robots` | Only `slug`, fallback `title`, fallback `description`, and `canonical` |
| Content async RSC (`L20-L32`) | `TermsContent()` fetches `[cms, page] = await Promise.all([getPublicCms(), getPublicPage("terms")])`, resolves `fallback` from `DEFAULT_SYSTEM_PAGES`, wraps `MaintenanceGate` + `isServerAuthMode() ? CmsPageRenderer : DemoPageClientGate` | `PrivacyContent()` performs the exact same flow with `"privacy"` | Only `slug` (`"terms"` vs `"privacy"`) |
| Default export (`L34-L40`) | `TermsPage()` wraps `<TermsContent />` in `<Suspense fallback={<div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>Loading page...</div>}>` | `PrivacyPage()` wraps `<PrivacyContent />` in the exact same `<Suspense>` fallback | Function name and inner component only |

## 3. Route Differences That Must Remain Independent

1. **Separate Next.js App Router files (`src/app/terms/page.tsx` and `src/app/privacy/page.tsx`):** Next.js App Router requires concrete `page.tsx` files per static route segment (`/terms` and `/privacy`). Merging routes onto `[slug]` is undesirable because `/terms` and `/privacy` have dedicated SEO fallbacks, explicit entries in `src/app/sitemap.ts:33-42` (`staticPaths`), explicit `revalidatePath("/privacy")` / `revalidatePath("/terms")` calls in `src/lib/cms/store.ts:79-80`, and dedicated test assertions (`scripts/qa-browser.mjs:601,1136-1137`, `scripts/verify-cms.ts:279-280,301-334`).
2. **CMS & Fallback Legal Content:** Content differs cleanly via `getPublicPage("terms")` vs `getPublicPage("privacy")` and `DEFAULT_SYSTEM_PAGES` in `src/lib/cms/defaults.ts` (seeded from `termsDoc` and `privacyDoc` in `src/content/legal.ts`).
3. **Why `/faq` and `[slug]` stay outside any merge:** `src/app/faq/page.tsx` adds FAQ schema JSON-LD, category grouping, and `<details className="faq-item">` accordions (`DemoFaqClientGate`), while `src/app/[slug]/page.tsx` handles dynamic `params`, OpenGraph images, and HTTP 404 `notFound()` rather than `DEFAULT_SYSTEM_PAGES` fallback.

## 4. Next.js 16 & Server/Client Boundary Constraints

- Per `node_modules/next/dist/docs/01-app/01-getting-started/14-metadata-and-og-images.md:27` and `03-api-reference/04-functions/generate-metadata.md`, `generateMetadata` MUST be exported directly from Server Component route files (`page.tsx`). Each `page.tsx` can delegate its body to a shared server helper, provided `export async function generateMetadata()` stays statically declared on each route file.
- `MaintenanceGate` (`src/components/common/MaintenanceView.tsx:22`) calls `await connection()` when maintenance mode is enabled, which under `cacheComponents: true` (`next.config.ts:5`) requires the `<Suspense>` boundary in both `page.tsx` files.
- `CmsPageRenderer.tsx` is imported by `"use client"` `DemoPageClientGate.tsx:8`, whereas `publicContent.ts` imports `"server-only"` and `MaintenanceView.tsx` imports `connection` from `next/server`. Therefore, any shared server route wrapper MUST live in a dedicated server-only component file (never inside `CmsPageRenderer.tsx`).

## 5. Consolidation Worthiness Assessment & Recommendation

- **Recommended action:** **`KEEP` (Consolidation Optional / Low Value)**
- **Honest line & complexity math:**
  - Today: `40 + 40 = 80` total lines across 2 flat, easy-to-read route files (`0` nesting beyond JSX `<Suspense>`).
  - If consolidated: creating a new server component + metadata helper (e.g. `src/components/common/SystemLegalPage.tsx`, ~`38`L) plus thin wrappers (`~16`L in `terms/page.tsx` + `~16`L in `privacy/page.tsx`) totals ~`70` lines across **3 files** instead of **2 files**, saving only **~10 net lines** while introducing an extra indirection layer over App Router conventions.
- **Verdict:** Both files are genuinely duplicated structurally, so consolidation is technically safe if standardized legal pages expand (for example, if a third static legal route like `/refund-policy` is introduced). For only two 40-line route files, keeping them separate is simpler (`KEEP`), with minimal net value from extracting a 3rd file.
