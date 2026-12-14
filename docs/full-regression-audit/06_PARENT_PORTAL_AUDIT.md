# 06 - Parent Portal Audit

Server-mode tabs: `DashboardShell.tsx:139-150` plus "Student remarks" and "Account".

## 1. Authentication and child linkage

| Check | Evidence | Result |
|---|---|---|
| Parent login | `/api/auth/login`, session cookie (`src/lib/auth/session.ts`) | Same flow as other roles |
| Linked children | `getCurrentIdentity` loads `parent_student_links` with `is_verified = true` (asserted by `scripts/verify-auth-profiles.mjs:27-33`) | Test passed this session |
| Link creation | `approve.ts:196` inserts link with `is_verified: true` during registration approval | Source |
| Multiple children | `<select id="workspace-child">` over `user.children` (`ServerDashboardShell.tsx:89-101`) | Present |
| Child switching | every child-scoped module receives `key={profile.id}` and `studentId={profile.id}` (`ServerDashboardShell.tsx:107,111,113,115-120`) | Remounts and refetches |
| No-children state | `profileStatus = "missing"` when no verified children (`verify-auth-profiles.mjs:65-69`); shell shows "Your account setup is incomplete" (`ServerDashboardShell.tsx:31-33`) | Test passed this session |

## 2. API-level parent-child authorization

| API | Enforcement | Evidence |
|---|---|---|
| `/api/academic` (materials, homework, timetable, results, remarks, notices) | `studentFor`: parent must pass a `studentId` present in `identity.children` | `src/lib/academic/access.ts:31-33` |
| Download | `studentFor(actor, studentIdParam)` then enrollment check | `materials.ts:489-491,548-557` |
| `/api/attendance` | parent requires `studentId`, checked against verified children | `scripts/verify-attendance-api.mjs` asserts this; passed this session |
| `/api/assignments` | `identity.children.some(...)` | `assignments/route.ts:43` |
| `/api/fees`, `/api/fees/qr` | DB join `parents.user_id = actor.id AND parent_student_links.is_verified = true` | `src/lib/finance/ledger.ts:28-34` |

Conclusion: parent-child authorization is enforced server-side for every parent-facing API inspected. API test coverage exists only for attendance (`verify-attendance-api.mjs`) and identity (`verify-auth-profiles.mjs`).

## 3. Findings

### PAR-01 No parent-child link management after approval
- No API to unlink, re-link or verify links; only `approve.ts:196` creates links.
- Severity: Medium. Confidence: Confirmed (no route under `src/app/api` handles links).
- Impact: custody changes or mistakes need direct DB edits.

### PAR-02 Parent fee submissions can exceed balance through pending proofs
- File: `src/lib/finance/ledger.ts:128-139` compares amount to `balance` (allocations and adjustments only), ignoring other pending submissions.
- Severity: Medium. Confidence: Confirmed.
- Impact: admin review queue can receive several pending proofs totalling more than the dues.

### PAR-03 Future transfer dates accepted
- File: `src/lib/finance/rules.ts:15` (`isDate`, per delegated inspection), used at `ledger.ts:129`.
- Severity: Low. Confidence: Likely.

### PAR-04 Parent cannot see homework submission state beyond own child list
- `readAcademic` returns submissions filtered by the selected child (`read.ts:107`). Works as designed; no parent action exists (parents cannot submit). Informational.

### PAR-05 Online Classroom and Digital Student ID are placeholders
- `ServerDashboardShell.tsx:122-131`. Severity: Medium (visible dead ends). Confidence: Confirmed.

### PAR-06 Parent dashboard overview has no fee or attendance summary
- `ServerAcademic.tsx:108-118`. Severity: Low. Confidence: Confirmed.

## 4. Demo-mode notes (development only)
The prior audit (`docs/audit/FOUR_PORTAL_INTEGRATION_REPORT.md:105`) reports no sibling switcher in the Demo shell and hardcoded parent KPIs. These do not affect production because `isServerAuthMode()` is true when `NODE_ENV === "production"`. Not re-verified line by line in this session.
