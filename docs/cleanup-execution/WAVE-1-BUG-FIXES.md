# Wave 1 Bug Fixes Report

All 6 confirmed Wave 1 bugs from the Phase 1 audit were reproduced in the current source code and fixed with minimal, root-cause edits following `AGENTS.md` and Ponytail principles (no code comments, no em/en dashes, no emojis, shared helpers instead of duplicated logic).

## Bug 1: `EnquirySection.tsx` Malformed `* *` Required Field Labels

- **File:** `src/components/landing/EnquirySection.tsx`
- **Lines (before -> after):** lines 23, 652, 701, 757-758 -> lines 23-26, 657, 706, 762-764
- **Problem:** `DEFAULT_ENQUIRY_FORM` in `src/lib/cms/defaults.ts` sets `studentNameLabel` to `"Student Full Name *"` and `contactNumberLabel` to `"Parent / Guardian Contact Number *"`, which already end with `*`. `EnquirySection.tsx` appended `" *"` unconditionally on lines 652 and 701 (and when `requireEmail` was enabled on lines 757-758), rendering `* *` in the public UI whenever CMS labels kept the default or user-entered trailing asterisk.
- **Fix:** Added a module-level helper `requiredLabel(label: string)` that trims trailing whitespace and appends ` *` only when the string does not already end with `*`. Applied `requiredLabel(...)` to `studentNameLabel`, `contactNumberLabel`, and `emailLabel` (when `formCfg.requireEmail` is true).
- **Regression checks:** `npm run typecheck`, `npm run lint`, `npm run test:content`, `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts`, and `npm run build` passed.

## Bug 2: `HeroGallery.tsx` Next.js 16 Image `preload` and `loading` Conflict

- **File:** `src/components/landing/HeroGallery.tsx`
- **Lines (before -> after):** lines 265-268 -> lines 265-267
- **Problem:** `<Image>` set both `preload={!isClone && index < 2}` and `loading={!isClone && index < 2 ? "eager" : "lazy"}` simultaneously. Per `node_modules/next/dist/docs/03-api-reference/02-components/image.md` (lines 287-290), `preload` must not be combined with `loading` (and is intended for a single LCP element rather than multiple items).
- **Fix:** Removed `preload={!isClone && index < 2}` while preserving `loading={!isClone && index < 2 ? "eager" : "lazy"}`.
- **Regression checks:** `npm run typecheck`, `npm run lint`, `npm run test:content`, and `npm run build` passed.

## Bug 3: `faq/page.tsx` Missing FAQ Accordion CSS Classes

- **File:** `src/app/faq/page.tsx`
- **Lines (before -> after):** lines 101-132 -> lines 101-133
- **Problem:** Unlike `src/components/landing/FaqPreview.tsx`, the dedicated FAQ page rendered `<details>`, `<ChevronDown>`, and the answer `<div>` without `className="faq-item"`, `aria-hidden="true" className="faq-chevron"`, and `className="faq-answer"`, so the accordion styling, chevron rotation, and answer transitions defined in `src/app/globals.css` did not apply.
- **Fix:** Added `className="faq-item"` to `<details>`, `aria-hidden="true" className="faq-chevron"` to `<ChevronDown>`, and `className="faq-answer"` to the answer container `<div>`.
- **Regression checks:** `npm run typecheck`, `npm run lint`, `npm run test:content`, and `npm run build` passed.

## Bug 4: `Button.tsx` and `Card.tsx` Inline Style vs `:hover` CSS Specificity Conflicts

- **Files:** `src/components/ui/Button.tsx`, `src/components/ui/Card.tsx`
- **Lines:**
  - `src/components/ui/Button.tsx`: lines 42-112 -> lines 42-78
  - `src/components/ui/Card.tsx`: lines 25-38 -> lines 25-33
- **Problem:**
  - `Button.tsx` applied inline `border: "1px solid transparent"` and inline `backgroundColor`, `color`, and `borderColor` from `variantStyles` alongside `.btn-${variant}` classes. Because `.btn-secondary:hover`, `.btn-outline:hover`, `.btn-soft:hover`, and `.btn-secondary:active` in `src/app/globals.css` (lines 622-700) do not use `!important`, inline styles permanently overrode their hover/active states.
  - `Card.tsx` applied inline `backgroundColor`, `border`, `borderRadius`, `boxShadow`, and `transition` alongside `.surface-card` (`src/app/globals.css` lines 309-320), blocking `.surface-card:hover` border-color and box-shadow transitions.
- **Fix:**
  - In `Button.tsx`, removed the redundant inline `variantStyles` color/border map and inline `border: "1px solid transparent"` so `.btn-${variant}` in `globals.css` controls colors, borders, and `:hover`/`:active` transitions cleanly, while preserving size styles, `letterSpacing`, disabled `cursor`/`opacity`, `boxShadow` on elevated variants (`primary`, `accent`, `secondary`), and caller `...style` overrides.
  - In `Card.tsx`, removed inline `backgroundColor`, `border`, `borderRadius`, `boxShadow`, and `transition` so `.surface-card` and `.surface-card:hover` in `globals.css` take effect while retaining `padding`, `interactive` cursor, and caller `...style` overrides.
- **Regression checks:** `npm run typecheck`, `npm run lint`, and `npm run build` passed.

## Bug 5: Five API Routes Returning `503` on `readJsonBounded` Client Input Errors

- **Files and lines:**
  - `src/lib/auth/requestSafety.ts`: added `readJsonRecord` helper at lines 46-54 (preserving existing `readJsonBounded` behavior required by `scripts/verify-safety.mjs`).
  - `src/app/api/admin/account/route.ts`: lines 6, 41 -> lines 6, 41-42 (`PATCH`).
  - `src/app/api/admin/enquiries/route.ts`: lines 2, 46 -> lines 2, 46-47 (`PATCH`).
  - `src/app/api/cms/media/route.ts`: lines 2, 70 -> lines 2, 70-71 (`PATCH`).
  - `src/app/api/cms/pages/route.ts`: lines 2, 22-26 -> lines 2, 22-26 (`POST`, also delegated by `PATCH`).
  - `src/app/api/enquiries/route.ts`: lines 6, 48-61 -> lines 6, 48-51, 61 (`POST`).
- **Problem:** `readJsonBounded()` throws `Error("invalid_request")`, `SyntaxError`, or `TypeError` when a request body is missing, malformed JSON, invalid UTF-8, or exceeds `maxBytes`. In all five routes, those exceptions occurred inside the outer route `try` block and fell into the catch handler returning HTTP `503` (and in `admin/account`, `admin/enquiries`, and `cms/media`, JSON `null` payloads also caused a `TypeError` caught as `503`).
- **Fix:** Added a single shared helper `readJsonRecord(request, maxBytes)` in `src/lib/auth/requestSafety.ts` that wraps `readJsonBounded`, validates non-null plain object payloads, and returns `null` on invalid/malformed/oversized JSON without catching downstream DB exceptions. Updated all five routes to use `readJsonRecord` and return HTTP `400` on `null` while keeping genuine database/runtime failures mapped to `503` (and SQLSTATE `23505` mapped to `409` in `admin/account`).
- **Regression checks:** `node --import tsx scripts/verify-safety.mjs` passed, 7/7 inline boundary assertions on `readJsonRecord` passed, `npm run typecheck`, `npm run lint`, and `npm run build` passed.

## Bug 6: `/api/fees/qr` Calling Full 10+ Query `readFees()` Pipeline

- **Files and lines:**
  - `src/lib/finance/ledger.ts`: added `readFeeQrTarget` at lines 72-85.
  - `src/app/api/fees/qr/route.ts`: lines 5-6, 18-26 -> lines 5-6, 18-26.
- **Problem:** `GET /api/fees/qr` previously called `readFees(actor, studentId, page)` (up to 10-12 queries fetching 30 paginated obligations, up to 300 adjustments/payments/receipts/submissions, pending submissions queue, duplicate references, and admin enrollments) solely to obtain one obligation's `balancePaise` and central `payee.upiId`. In addition, obligations outside the current `page` failed with `404`, and `FinanceError` exceptions (such as `400 invalid_request` or `403 forbidden` from `payerStudent`) fell into the generic `catch` returning `503`.
- **Fix:** Added `readFeeQrTarget(actor, obligationId, studentId)` in `src/lib/finance/ledger.ts`. It enforces the exact same `payerStudent(actor, studentId)` authorization check (0 DB queries for `academy-admin`, 1 for `student`, 1 for `parent`), then executes 4 small targeted queries in parallel (`getPayee()`, single `fee_obligations` row filtered by `obligationId` and authorized `scope`, summed `fee_adjustments` for `obligationId`, and summed `fee_allocations` for `obligationId`). Updated `/api/fees/qr/route.ts` to call `readFeeQrTarget` and handle `financeFailure(error)` in `catch` identically to `/api/fees/route.ts`, while keeping the SVG QR output, HTTP headers, `401`/`403`/`404` checks, and response contract unchanged.
- **Regression checks:** `npm run test:fees` (17/17 checks), `npm run test:browser-qa` (15/15 checks), `npm run typecheck`, `npm run lint`, and `npm run build` passed.
