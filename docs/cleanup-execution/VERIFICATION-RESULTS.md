# Verification Results Report

All commands below were executed directly in this session after Wave 0 deletions and Wave 1 edits.

## Summary Table

| Check / Command | Status | Exit Code | Notes |
|---|---|---|---|
| `npm run typecheck` | PASS | 0 | Clean `tsc --noEmit` |
| `npm run lint` | PASS | 0 | 0 errors; 6 pre-existing `@next/next/no-img-element` warnings in untouched dashboard components |
| `npm run test:content` | PASS | 0 | Verified content, subject flags, zero em/en dashes, zero emojis, zero placeholders |
| `npm run test:contrast` | PASS | 0 | Verified all WCAG contrast token pairs |
| `npm run cms:sync:verify` | PASS | 0 | `snapshotValid: true`, `sourceGeneratedValid: true`, `publishedVersion: 13`, `sourceExportedVersion: 13`, `dbAvailable: false` (`snapshot_fallback` in offline sandbox) |
| `npm run build` | PASS | 0 | Passed cleanly on retry (46/46 static/PPR/dynamic routes); first run hit transient Windows sandbox `EPERM: operation not permitted, mkdir` on `\_not-found` |
| `node --import tsx scripts/verify-safety.mjs` | PASS | 0 | `Safety request boundary checks passed` (plus 7/7 inline `readJsonRecord` boundary assertions passed) |
| `npm run test:fees` | PASS | 0 | 17/17 fee management verification tests passed |
| `npm run test:attendance-api` | PASS | 0 | 5/5 attendance API verification groups passed |
| `npm run test:auth-profiles` | PASS | 0 | 6/6 auth profile identity and client loading groups passed |
| `npm run test:browser-qa` | PASS | 0 | 15/15 browser QA simulation checks passed |
| `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts` | PASS | 0 | 153 CMS hydration, validation, palette, footer routing, and hygiene checks passed |
| `npm run test:media` | FAIL | 1 | Expected failure in offline sandbox: `network unavailable (fetch failed)` on external `images.unsplash.com` URLs |
| Diff hygiene check on all 13 modified source files | PASS | 0 | Confirmed `emEnDash=False` and `comment=False` for all 13 edited `.ts`/`.tsx` files |

## Key Raw Outputs

### `npm run typecheck`

```text
> aroush-academy@0.1.0 typecheck
> tsc --noEmit
```

### `npm run lint`

```text
> aroush-academy@0.1.0 lint
> eslint


C:\Users\mddan\Desktop\Aroush-Academy\src\components\dashboard\DigitalIdCard.tsx
  368:13  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element

C:\Users\mddan\Desktop\Aroush-Academy\src\components\dashboard\FeesModule.tsx
  2226:17  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element
  2499:27  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element
  2658:27  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element

C:\Users\mddan\Desktop\Aroush-Academy\src\components\dashboard\IdCardManagementModule.tsx
  1040:31  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element
  1612:23  warning  Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images. This may incur additional usage or cost from your provider. See: https://nextjs.org/docs/messages/no-img-element  @next/next/no-img-element

✖ 6 problems (0 errors, 6 warnings)
```

### `npm run test:content`

```text
PASS: All 13 MediaItems have valid unique IDs, distinct Unsplash photo IDs, honest alt, and isStock: true.
PASS: All 15 subjects across all courses have an explicit verified boolean flag.
PASS: Zero em dash, zero en dash, zero emojis across src/content, src/components/landing, src/components/common, and src/app.
PASS: Zero REPLACE_ME placeholders found across scanned content and app files.
All content verification checks passed successfully!
```

### `npm run test:contrast`

```text
[PASS] Primary Ink text (#2C241E) on Light Limestone background (#F6F2EA): 13.65:1 (Min 4.5:1)
[PASS] Primary Ink text (#2C241E) on Warm Surface (#FDFBF7): 14.74:1 (Min 4.5:1)
[PASS] Primary Ink text (#2C241E) on Warm Limestone highlight (#D8CCB8): 9.61:1 (Min 4.5:1)
[PASS] Button White text (#FFFFFF) on Primary Brick Red button (#A0523D): 5.57:1 (Min 4.5:1)
[PASS] Button White text (#FFFFFF) on Secondary Deep Sage button (#595E4F): 6.69:1 (Min 4.5:1)
[PASS] Brick link (#823F2D) on Light Limestone background (#F6F2EA): 6.97:1 (Min 4.5:1)
[PASS] Brick link (#823F2D) on Warm Surface (#FDFBF7): 7.53:1 (Min 4.5:1)
[PASS] Sidebar White text (#FFFFFF) on Deep Sage sidebar (#3E4337): 10.18:1 (Min 4.5:1)
[PASS] Sidebar Limestone text (#D8CCB8) on Deep Sage sidebar (#3E4337): 6.42:1 (Min 4.5:1)
[PASS] Sidebar Sign-out tint (#F2B8A8) on Deep Sage sidebar (#3E4337): 5.91:1 (Min 4.5:1)
[PASS] Secondary text (#594D43) on Light Limestone background (#F6F2EA): 7.33:1 (Min 4.5:1)
[PASS] Secondary text (#594D43) on Warm Surface (#FDFBF7): 7.91:1 (Min 4.5:1)
[PASS] Secondary text (#594D43) on Warm Limestone highlight (#D8CCB8): 5.16:1 (Min 4.5:1)
[PASS] Brick Red accent (#A0523D) on Warm Surface (#FDFBF7) [non-text UI]: 5.39:1 (Min 3:1)
[PASS] Brick Red accent (#A0523D) on Light Limestone background (#F6F2EA) [non-text UI]: 4.99:1 (Min 3:1)
[PASS] Input border (#6E7463) on Warm Surface (#FDFBF7) [non-text UI]: 4.68:1 (Min 3:1)
[PASS] Input border (#6E7463) on Light Limestone background (#F6F2EA) [non-text UI]: 4.33:1 (Min 3:1)
All CSS token pairs meet or exceed their required WCAG contrast thresholds!
```

### `npm run cms:sync:verify`

```text
[cms-sync] Verify Passed
  ok: true
  snapshotValid: true
  sourceGeneratedValid: true
  publishedVersion: 13
  sourceExportedVersion: 13
  dbAvailable: false
  dbPublishedVersion: null
  isSnapshotUpToDate: offline
  sourceUpToDate: true
  snapshotAheadOfDb: false
  localMediaMissing: 0
  mediaMissingCount: 0
  status: snapshot_fallback
  lastError: Database connection timed out while reading CMS status.
```

### `npm run build` (Retry Run)

```text
▲ Next.js 16.4.6 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 52ms
- Cache Components enabled
- Partial Prefetching enabled

  Creating an optimized production build ...
✓ Compiled successfully in 1265ms
  Running TypeScript ...
  Finished TypeScript in 5.2s ...
  Collecting page data using 7 workers ...
  Generating static pages using 7 workers (46/46) in 1038ms
  Finalizing page optimization ...
```

*(Note: Initial `npm run build` failed transiently with Windows sandbox `EPERM: operation not permitted, mkdir 'C:\Users\mddan\Desktop\Aroush-Academy\.next\server\app\_not-found.segments\_not-found'`; the immediate retry succeeded cleanly with 46/46 pages built.)*

### `node --import tsx scripts/verify-safety.mjs` & `readJsonRecord` Boundary Check

```text
Safety request boundary checks passed
PASS: readJsonRecord boundary cases (7/7)
```

Note: Running bare `node scripts/verify-safety.mjs` without `--import tsx` fails with `ERR_MODULE_NOT_FOUND` on `next/server` imported by `src/lib/auth/requestSafety.ts`.

### `npm run test:attendance-api` and `npm run test:auth-profiles`

```text
PASS: students read only their own records; supplied IDs and headers cannot override ownership
PASS: parents read each authorized child and receive the same denial for unlinked or nonexistent children
PASS: missing/expired sessions, roles, incomplete profiles, empty attendance and database errors remain distinct
PASS: strict dates, bounded requests, inclusive filters, stable pagination and page summaries
PASS: demo mode cannot serve fabricated attendance through this endpoint

PASS: session identity scopes student, teacher, parent and admin profiles
PASS: missing profiles and parents without children have explicit empty states
PASS: missing, invalid, expired and suspended sessions are denied
PASS: endpoint ignores supplied identity, denies missing session and contains database errors
PASS: identity loading distinguishes authenticated, unauthenticated, missing profile and server error
PASS: network failures and malformed responses never become valid identities
```

### `npm run test:fees`, `npm run test:browser-qa`, and `scripts/verify-cms.ts`

- `npm run test:fees`: exit code `0`, `ALL 17 FEE MANAGEMENT VERIFICATION TESTS PASSED SUCCESSFULLY!`.
- `npm run test:browser-qa`: exit code `0`, `ALL 15/15 BROWSER QA WORKFLOW CHECKS PASSED SUCCESSFULLY!`.
- `node --experimental-strip-types --loader ./scripts/loader.mjs scripts/verify-cms.ts`: exit code `0`, all 153 checks printed `PASS: ...`.

## Checks Not Executed in Phase 2

Live PostgreSQL / browser E2E suites (`db:ping`, `db:test:phase-a`, `db:test:admissions`, `db:test:auth`, `test:attendance-postgres`, `test:auth-http`, `test:auth-profiles:browser`, `qa:browser`) were not run because database operations, network requests outside the sandbox, and browser E2E server mutations are outside Phase 2's offline cleanup scope.
