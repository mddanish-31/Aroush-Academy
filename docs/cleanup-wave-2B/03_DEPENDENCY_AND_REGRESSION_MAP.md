# 03 - Dependency and Regression Map (Wave 2B)

## 1. Candidate A (`terms/page.tsx` & `privacy/page.tsx`) Dependencies

- **Inbound Route Consumers:**
  - `src/components/common/Footer.tsx:451-456` (`<Link href="/privacy">` and `<Link href="/terms">`)
  - `src/app/sitemap.ts:8, 33-42` (hardcodes `staticPaths = new Set(["faq", "privacy", "terms"])` and static URL entries)
  - `src/lib/cms/store.ts:79-80` (`revalidatePath("/privacy")`, `revalidatePath("/terms")`)
- **Outbound Imports:**
  - `src/app/terms/page.tsx` & `src/app/privacy/page.tsx` import:
    - `next` (`Metadata`) & `react` (`Suspense`)
    - `@/components/common/CmsPageRenderer` (NOTE: also imported by client `DemoPageClientGate.tsx`)
    - `@/components/common/DemoPageClientGate` (`"use client"`)
    - `@/components/common/MaintenanceView` (imports `connection` from `next/server`)
    - `@/lib/auth/mode` (`isServerAuthMode`)
    - `@/lib/cms/defaults` (`DEFAULT_SYSTEM_PAGES`)
    - `@/lib/cms/publicContent` (`"server-only"` module)
- **CSS & Selectors:**
  - `.container-narrow` in `Suspense` fallback (`L36`) and inside `CmsPageRenderer` (`L8`).
  - Footer visibility matrix tested in `scripts/verify-cms.ts:279-334` (`/privacy`, `/terms`).
  - Public axe & console verification in `scripts/qa-browser.mjs:601, 1136-1137`.
- **Dynamic Loading:** None (`terms/page.tsx` and `privacy/page.tsx` are statically analyzed Next.js App Router pages, currently built as static routes `○ /terms` and `○ /privacy`).
- **Regression Hazards If Consolidated Incorrectly:**
  1. Putting server-only `publicContent` / `MaintenanceGate` helpers inside `CmsPageRenderer.tsx` breaks the client bundle (`DemoPageClientGate.tsx` imports `CmsPageRenderer.tsx`).
  2. Re-exporting `generateMetadata` indirectly or omitting direct `export async function generateMetadata()` in `page.tsx` risks breaking Next.js 16 static metadata detection.
  3. Omitting the `<Suspense>` boundary wrapping `<MaintenanceGate>` triggers a Next.js 16 Cache Components build error (`Uncached data was accessed outside of <Suspense>`).
  4. Consolidating routes into `[slug]/page.tsx` removes route-specific SEO defaults and changes `notFound()` behavior when DB fallback is offline.

## 2. Candidate B (`CmsFooterDesignPanel.tsx` & `CmsDesignTab.tsx`) Dependencies

- **Import Chain (all `"use client"` components, static imports):**
  - `src/app/cms/page.tsx` & `src/app/developer/page.tsx` -> `<CmsWorkspace />`
  - `CmsWorkspace.tsx:56, 1253` -> `<CmsDesignTab />` (`subTab="theme"` passes `draft` and `onUpdateDraft`)
  - `CmsWorkspace.tsx:58, 1208` -> `<CmsFooterManager />` -> (`L54, L1018`) `<CmsFooterDesignPanel />` (passes `design` and `onChange`)
  - Both `CmsDesignTab.tsx:11` and `CmsFooterDesignPanel.tsx:8` already import from `../CmsPrimitives` (`src/components/cms/CmsPrimitives.tsx`).
- **Utilities & Types Used:**
  - `isValidHexColor`, `contrastRatioHex` from `@/lib/cms/contrast`
  - `DEFAULT_DESIGN_TOKENS`, `DEFAULT_FOOTER_DESIGN` from `@/lib/cms/defaults`
  - `DesignTokensConfig`, `FooterDesignConfig` from `@/content/types`
  - `cmsInputStyle` from `../CmsPrimitives`
- **Tests Covering These Files:**
  - `scripts/verify-cms.ts:344, 353, 357, 384-390` explicitly reads `CmsPrimitives.tsx`, `CmsFooterDesignPanel.tsx`, and `CmsDesignTab.tsx` from disk to verify zero em/en dashes, zero emojis, and zero code comments.
  - `npm run typecheck`, `npm run lint`, and `npm run build` compile all client CMS components (`○ /cms` and `/developer`).
- **CSS & Selectors:**
  - Uses CSS custom properties `--color-border`, `--color-danger`, `--color-success`, `--color-input-border`, `--color-surface`, `--brand-limestone-light`, `--brand-ink`, `--radius-md`, `--font-mono`, `--space-5`, and `cmsInputStyle`. No custom class selectors in `globals.css` target the color-grid internals directly.
- **Regression Hazards If Consolidated Incorrectly:**
  1. Deleting `CmsFooterDesignPanel.tsx` causes `CmsFooterManager.tsx` (if not updated) and `scripts/verify-cms.ts:353` (`readFileSync`) to fail.
  2. Changing `"Reset Default Palette"` behavior in `CmsDesignTab.tsx:294` from spreading `DEFAULT_DESIGN_TOKENS` (including font fields) or changing `"Reset Terracotta Palette"` in `CmsFooterDesignPanel.tsx:48` could silently change user-expected reset behavior.
  3. Changing `aria-label` formats (`label` for color picker, `${label} hex` for text input) or omitting `role="alert"` / `aria-invalid` breaks accessibility compliance.
  4. Leaving any `//` or `/*` code comment, em dash, or en dash in `CmsPrimitives.tsx`, `CmsDesignTab.tsx`, or `CmsFooterDesignPanel.tsx` fails `scripts/verify-cms.ts` and violates `AGENTS.md`.
