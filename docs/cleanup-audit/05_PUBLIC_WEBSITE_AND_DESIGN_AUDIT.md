# 05 - Public Website, Design System, and Assets Audit

- **Audited Surface:** `src/components/landing/` (`18` files, `3,657`L), `src/components/common/` (`10` files, `3,257`L), `src/components/ui/` (`3` files, `258`L), `src/components/auth/` (`2` files, `1,933`L), public routes under `src/app/` (`12` files), `src/app/globals.css` (`1,616`L), `src/styles/tokens.ts` (`151`L), `src/lib/motion/MotionProvider.tsx` (`143`L), `src/lib/siteUrl.ts` (`12`L), `public/images/classroom_hero.jpg`, and `src/content/types.ts` (`470`L).

---

## 1. Unused Design Files, Assets, and Dormant Components

1. **`public/images/classroom_hero.jpg` (`841,797` B) - `REMOVE` (P1):**
   - Only asset in `public/`. Zero references in `src/` or `scripts/` (cited only in outdated `README.md`). Deleting it removes ~`822 KB` of unused static weight.
2. **`src/styles/tokens.ts` (`151` lines, `3,673` B) - `REMOVE` (P1):**
   - Zero inbound imports anywhere in `src/`, `scripts/`, or `scratch/`.
   - Drifted duplicate of `src/app/globals.css:4-138` and `DEFAULT_DESIGN_TOKENS` (`src/lib/cms/defaults.ts:19-36`): `accentSubtle` (`0.54` alpha vs `0.44` in `globals.css:49`), missing `system-ui` in `fontSans`, missing `--footer-*` / `--btn-*` / `--transition-*` tokens.
3. **`src/components/landing/Pricing.tsx` (`224` lines) - `REMOVE` (P1):**
   - Gated off via `site.featureFlags.showPricing` (`false` in `site.ts:11` & `published-content.json`). Renders illustrative SaaS pricing tiers (`Starter Academy`, `Growth Campus`, `Enterprise Network`) unrelated to coaching classes. Sole consumer of legacy `PricingTier` (`src/types/index.ts:250`).
4. **`src/components/landing/FinalCta.tsx` (`60`L) & `Reviews.tsx` (`108`L) - `INVESTIGATE` (P2):**
   - `FinalCta.tsx` is gated off (`sectionVisibility["final-cta"]: false`) and explicitly labeled `"Optional Legacy Closing Banner & Portal Showcase"` in `CmsFaqEnquiryEditor.tsx:507`. Also uses raw `<a>` instead of Next `<Link>`.
   - `Reviews.tsx` is disabled (`showSampleReviews: false`, `reviews: []`); if retained for CMS, replace duplicated header JSX (`L24-56`) with shared `<SectionHeading>`.
5. **Unused Props & Types Across Public Components:**
   - `PreviewChromeSync.tsx`, `PublicSiteFrame.tsx`, and `Footer.tsx` (`:20, :161`) pass/accept `media?: MediaCollection` which `Footer.tsx` never destructures or reads (`SIMPLIFY`, P2).
   - `src/content/types.ts`: `BuiltInSectionId` (`L441`) has `0` references anywhere; `RoleItem` (`L310` / `landing.roles`) is validated and stored in JSON but never rendered by any public component; `MediaKind` / `VideoSource` (`L1-20`) are never populated/rendered (`SIMPLIFY`, P2).
   - `src/components/ui/`: `Badge.tsx`, `Button.tsx`, `Card.tsx` have **0** imports across the public `landing/` and `common/` site (used only in dashboard/auth modules).

---

## 2. Confirmed Bugs, Style Conflicts, and Next.js 16 Issues

| Severity / Area | Exact File : Lines | Finding & Impact | Recommended Action |
|---|---|---|---|
| **P0 Bug: Double Asterisk & Default Mismatch** | `EnquirySection.tsx:39, 652, 701` | Appends ` *` to labels `{formCfg.studentNameLabel} *` and `{formCfg.contactNumberLabel} *` that already end with `" *"`, rendering `"Student Full Name * *"` and `"Parent / Guardian Contact Number * *"`. Also defaults `targetClass` to `"Class IX-X"` absent from `classOptions` (`Class V..Class XII`) and doesn't resync if `formCfg` options change. | `SIMPLIFY` (strip trailing duplicate `*`, extract reusable `<EnquiryField>` & CSS classes to cut `920L` roughly in half, replace hardcoded `#7B2518`/`#FDF2F0`/`#C94D3B` hexes) |
| **P1 Bug: SSR `/faq` Accordion Regression** | `src/app/faq/page.tsx:65, 85, 101-132` vs `DemoPageClientGate.tsx:85-207` | `DemoFaqClientGate` duplicates `/faq` JSX and includes `.faq-item`, `.faq-chevron`, `.faq-answer`, and `aria-hidden="true"` on `ChevronDown` (activating `interpolate-size` & chevron rotation in `globals.css:1055-1097`), whereas production SSR `faq/page.tsx` OMITS all 3 classes and `aria-hidden` and hardcodes `var(--font-fraunces)` instead of `var(--font-display)`. | `SIMPLIFY` (`/faq/page.tsx` + remove `DemoPageClientGate` or share `<FaqDirectoryView>`) |
| **P1 Bug: Next.js 16 `<Image>` Prop Conflict** | `HeroGallery.tsx:266-267` | Uses both `preload={!isClone && index < 2}` and `loading={...}` on the same `<Image>` (`node_modules/next/dist/docs/` prohibits combining `preload` with `loading` and warns against preloading multiple LCP candidates). | `SIMPLIFY` (keep `loading` or single `fetchPriority="high"` on first visible tile only) |
| **P1 Bug: Button / Card Hover Silently Overridden** | `Button.tsx:58-73`, `Card.tsx:26-29` vs `globals.css:309-320, 640-700` | Inline `backgroundColor`, `borderColor`, and `boxShadow` on `<Button>` and `<Card>` silently override `.btn-secondary:hover`, `.btn-outline:hover`, `.btn-soft:hover`, and `.surface-card:hover` because those CSS selectors omit `!important`. | `SIMPLIFY` (move surface styles cleanly into CSS classes, drop conflicting inline style overrides) |
| **P1 Palette Conflict vs `AGENTS.md`** | `AGENTS.md:18` vs `globals.css`, `defaults.ts`, `CmsSyncPanel.tsx` | `AGENTS.md` locks `#2F4156` Navy / `#567B8D` Teal / `#C8D9E6` Sky Blue / `#F5F0EB` Beige / `#FFFFFF`, while `globals.css`, `defaults.ts`, `themeVars.ts`, and `published-content.json` implement Limestone `#F6F2EA` / Brick `#A0523D` / Sage `#8E9382` / Ink `#2C241E` (+ Terracotta `#A9573B` / Warm Ivory `#F5F1E8` footer). Only `CmsSyncPanel.tsx` uses `#2F4156`. Also `.aroush-footer-badge` & `.aroush-footer-cta` use `var(--radius-full)` pills (`globals.css:1370,1438`) vs `AGENTS.md` non-pill rule. | `INVESTIGATE` (`AGENTS.md` rule update vs UI alignment) |
| **P2 Leak & SSR Flash** | `Reveal.tsx:38-59` & `layout.tsx:116-118` | `Reveal` registers BOTH `IntersectionObserver` and `window.scroll`; whichever fires first leaves the other registered until unmount. Also starts `useState(false)` so every section renders at `opacity: 0` in SSR HTML until client hydration/RAF. | `SIMPLIFY` (clean mutual teardown or CSS-first reveal) |
| **P2 Duplicate Listeners & Auth Check** | `DemoHomeRenderer.tsx` vs `PublicSiteFrame.tsx:66-76` | Both subscribe to `"aroush-cms-updated"` & `"storage"` and call `readDemoPublishedCms()`. If Demo CMS is retired (`03_CMS_ARCHITECTURE_AUDIT.md`), `DemoHomeRenderer` and `DemoPageClientGate` can be removed cleanly. | `REMOVE` (with Demo CMS) |
| **P2 SEO URL Alignment** | `src/app/layout.tsx:103`, `robots.ts`, `sitemap.ts`, `siteUrl.ts`, `activate/page.tsx` | `robots.ts`, `sitemap.ts`, and JSON-LD read static `SITE_URL` instead of CMS `seo.canonicalBaseUrl` used by `generateMetadata()`. `activate/page.tsx` puts `"use client"` at page root so it cannot export `metadata` (`robots: noindex`). | `SIMPLIFY` |

---

## 3. `src/app/globals.css` (`1,616` Lines) Complexity Audit

`globals.css` can be pruned cleanly by removing:
1. **8 Dead CSS Classes & Keyframes (`0` hits in `src/`):**
   - `.glass-nav` (`L322-330, L417`) - `Header.tsx` currently inlines these exact styles instead (`:286-294`)
   - `@keyframes marquee-scroll` (`L368-375`) & `.marquee-wrapper` / `.marquee-strip` (`L377-407`)
   - `.role-banner` (`L424`)
   - `@keyframes section-reveal` (`L826-835`) & `.section-reveal` (`L553, L837-851`)
   - `.course-enquiry-link` (`L859-865`)
   - `.courses-gallery-viewport` (`L792-795`)
   - Dead auth selectors `.container-narrow form a[href*="register"]` / `a[href*="login"]` (`L897-903`; those links live outside `<form>`).
2. **22 Unused CSS Custom Properties:** `--brand-brick-subtle`, `--brand-sage-soft`, `--brand-sage-subtle`, `--brand-stone`, `--color-surface-soft`, `--color-primary-hover`, `--color-primary-light`, `--color-accent-subtle`, `--color-divider`, `--color-divider-subtle`, `--btn-secondary-text`, `--text-4xl`, `--text-5xl`, `--text-6xl`, `--leading-snug`, `--space-20`, `--space-24`, `--shadow-glow`, `--footer-terracotta-deep`, `--footer-espresso`, `--footer-warm-brown`, `--footer-beige`.
3. **Duplicated Reduced-Motion & Inline Component CSS:** Consolidate `3` `@media (prefers-reduced-motion)` blocks (`L355, L397, L841`), `2` duplicate `[data-motion="reduced"]` `.reveal-item` rules (`L549, L851`), and `5` component-specific reduced-motion blocks (`L928-1053`), plus absorb `<style jsx>` from `Header.tsx:1188-1197`, `CmsWorkspace.tsx:1280-1312`, and `ServerDashboardShell.tsx:134-145`.

---

## 4. Oversized Public / Auth Components & `gsap` Dependency Evaluation

- **`Header.tsx` (`1,201`L) -> Target ~`350`-`450`L:** Extract `<NavMenuItem>` (removes 6 copies of identical dropdown card JSX at `L449, 625, 747, 909, 1056, 1139`), extract `<AuthRoleMenu>`, migrate `<style jsx>` to `globals.css`, derive `mobileAccordion` dynamically from `settings.navGroups` instead of hardcoding `4` IDs (`L85-92`), and restore focus to `.mobile-toggle` on Escape.
- **`RegisterForm.tsx` (`1,268`L) -> `SIMPLIFY`:** Split `ServerRegisterForm` (`:30-631`) and `DemoRegisterForm` (`:640-1267`) and reuse a shared `<FormField>`/`<PasswordInput>` component instead of ~10 copy-pasted input style blocks; replace inline `isServerAuthMode` with `@/lib/auth/mode`.
- **`FooterIllustration.tsx` (`540`L) -> `INVESTIGATE` (`gsap` replacement):** Sole consumer of `"gsap": "^3.15.1"` across the entire repo. Its 12 timelines use only simple continuous `sine.inOut` transforms (`scaleX`, `scaleY`, `skewX`, `translateY`, `rotate`) which can be replaced by pure CSS `@keyframes` + `animation-play-state: paused` tied to `MotionProvider` & `prefers-reduced-motion`, eliminating the `gsap` runtime package from the public landing bundle. Also replace hardcoded `#321B12` (`12x`) and `#DCCDBB` (`2x`) strokes with CSS custom properties so CMS footer color edits affect the illustration.
- **Spelling Consistency:** `defaults.ts:130,140` & `publishedSite.ts` spell `"Aroush Academy"`, while `site.ts:4` spells `"ArousH Academy"` (`CookieConsent.tsx:7` uses `"aroushh_cookie_preferences_v1"` with double `h`).
- **`src/app/page.tsx:10`:** Uses unconditional `await connection()`, forcing every request dynamic despite `readPublishedCms()`'s `"use cache"` + `cacheTag("website-cms")`; evaluate gating dynamic cookies/maintenance check so `/` leverages Cache Components ISR.
