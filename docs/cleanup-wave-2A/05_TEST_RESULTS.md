# 05 - Wave 2A Test & Verification Results

All checks below ran after all Wave 2A deletions and edits to `package.json` and `docs/backend/*.md`.

## Summary Table

| Command | Outcome | Exit Code | Notes |
|---|---|---|---|
| `npm run test:safety` | PASS | 0 | Executed newly registered `node --import tsx scripts/verify-safety.mjs` |
| `npm run test:auth-profiles` | PASS | 0 | 6/6 auth profile identity and client loading groups passed |
| `npm run typecheck` | PASS | 0 | Clean `tsc --noEmit` |
| `npm run lint` | PASS | 0 | 0 errors; 6 pre-existing `@next/next/no-img-element` warnings in untouched dashboard components |
| `npm run test:content` | PASS | 0 | Verified media items, subject flags, zero em/en dashes, zero emojis, zero placeholders |
| `npm run test:contrast` | PASS | 0 | All CSS contrast pairs met or exceeded WCAG thresholds |
| `npm run cms:sync:verify` | PASS | 0 | Snapshot & generated source valid (v13); `dbAvailable: false` (`snapshot_fallback` in offline sandbox) |
| `npm run build` (Sandbox x3) | FAIL (Sandbox EPERM) | 1 | 3 sandbox runs hit transient Windows `EPERM: operation not permitted, mkdir` during parallel static prerender (`login.segments`, `_not-found.segments`, `dashboard.segments`) |
| `npm run build` (`BypassSandbox: true`) | PASS | 0 | Completed cleanly in 11s; TypeScript + all 46/46 static/PPR/dynamic routes built |

## Raw Command Outputs

### 1. `npm run test:safety`

```text
> aroush-academy@0.1.0 test:safety
> node --import tsx scripts/verify-safety.mjs

Safety request boundary checks passed
```

### 2. `npm run test:auth-profiles`

```text
> aroush-academy@0.1.0 test:auth-profiles
> node --import tsx scripts/verify-auth-profiles.mjs && node --import tsx scripts/verify-auth-profile-client.mjs

PASS: session identity scopes student, teacher, parent and admin profiles
PASS: missing profiles and parents without children have explicit empty states
PASS: missing, invalid, expired and suspended sessions are denied
PASS: endpoint ignores supplied identity, denies missing session and contains database errors
PASS: identity loading distinguishes authenticated, unauthenticated, missing profile and server error
PASS: network failures and malformed responses never become valid identities
```

### 3. `npm run typecheck`

```text
> aroush-academy@0.1.0 typecheck
> tsc --noEmit
```

### 4. `npm run lint`

- Exit code: `0`
- Summary: `6 problems (0 errors, 6 warnings)` (all 6 are pre-existing `@next/next/no-img-element` warnings in `src/components/dashboard/DigitalIdCard.tsx:368`, `FeesModule.tsx:2226,2499,2658`, and `IdCardManagementModule.tsx:1040,1612`; zero errors and zero warnings in any modified file).

### 5. `npm run test:content`

```text
PASS: All 13 MediaItems have valid unique IDs, distinct Unsplash photo IDs, honest alt, and isStock: true.
PASS: All 15 subjects across all courses have an explicit verified boolean flag.
PASS: Zero em dash, zero en dash, zero emojis across src/content, src/components/landing, src/components/common, and src/app.
PASS: Zero REPLACE_ME placeholders found across scanned content and app files.
All content verification checks passed successfully!
```

### 6. `npm run test:contrast`

- Exit code: `0`
- Output tail: `All CSS token pairs meet or exceed their required WCAG contrast thresholds!`

### 7. `npm run cms:sync:verify`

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

### 8. `npm run build` (`BypassSandbox: true` after 3 sandbox `EPERM` mkdir errors)

```text
> aroush-academy@0.1.0 build
> next build

Next.js 16.4.6 (Turbopack)
- Environments: .env.local
Running next.config.ts took 32ms
- Cache Components enabled
- Partial Prefetching enabled

Creating an optimized production build ...
Compiled successfully in 1074ms
Running TypeScript ...
Finished TypeScript in 4.0s ...
Collecting page data using 7 workers ...
Generating static pages using 7 workers (46/46) in 1412ms
Finalizing page optimization ...
```

## Skipped / Not Run Tests

- **Live database mutation / PostgreSQL / network suites (`db:ping`, `db:migrate:*`, `db:seed:*`, `db:test:auth`, `db:test:admissions`, `test:attendance-postgres`, `test:cms-sync`, `test:auth-http`, `test:media`, `qa:browser`):** Intentionally excluded from Wave 2A offline cleanup scope (no DB mutations, seeding, migrations, or external network checks run).
