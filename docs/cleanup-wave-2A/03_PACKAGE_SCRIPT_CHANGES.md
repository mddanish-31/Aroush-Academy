# 03 - Package Script Changes (`package.json`)

Only `scripts` entries inside `package.json` were edited. No dependencies (`dependencies` / `devDependencies`), scripts for live DB/CMS sync, or Node runner settings were altered or installed.

## Summary of Edits

| Script Key | Action | Old Value | New Value / Replacement Path |
|---|---|---|---|
| `test:auth-profiles:browser` | Removed | `"node scripts/verify-auth-profile-browser.mjs"` | Retired with `scripts/verify-auth-profile-browser.mjs`; replaced operationally by `npm run test:attendance-postgres` |
| `db:test:phase-a` | Removed | `"node --env-file=.env.local --import tsx scripts/db-test-phase-a.ts"` | Retired with broken `scripts/db-test-phase-a.ts`; schema constraints covered by `test:attendance-postgres` (`schema-cases.mjs`, `account-cases.mjs`, `fee-cases.mjs`), `db:test:auth`, `db:test:admissions` |
| `test:safety` | Added | Not previously registered in `package.json` | `"node --import tsx scripts/verify-safety.mjs"` |

## Exact Verification of Registered Script

Ran `npm run test:safety` after updating `package.json`:

```text
> aroush-academy@0.1.0 test:safety
> node --import tsx scripts/verify-safety.mjs

Safety request boundary checks passed
```
