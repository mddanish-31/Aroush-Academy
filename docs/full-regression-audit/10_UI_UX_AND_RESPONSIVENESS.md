# 10 - UI/UX and Responsiveness Audit

No UI files were modified. Live browser rendering and Playwright axe scans were NOT executed in this session (sandbox has no running server); visual/axe statements below either cite verified source code or reference prior saved reports with explicit attribution.

## 1. Cross-surface checklist

| Surface | Responsive layout | Loading / empty / error states | Accessibility / keyboard | Gaps observed in source |
|---|---|---|---|---|
| Public website | Grids use `auto-fit` / `minmax`; Wave 1 fixed `/faq` accordion CSS classes | `Suspense` fallback on `/` (`src/app/page.tsx:25`); form errors in `EnquirySection` | `aria-hidden` on `/faq` chevron; `Reveal.tsx:16,43-47` starts `opacity:0` (`isVisible=false`) and registers both `scroll` and `IntersectionObserver` | `src/app/page.tsx` SSR-hidden reveal flash; `ArousH` vs `Aroush` casing (`site.ts:4`); `globals.css` dead rules & duplicate reduced-motion blocks (documented in `docs/cleanup-audit/05_PUBLIC_WEBSITE_AND_DESIGN_AUDIT.md`) |
| CMS | `CmsColorTokenGrid` uses `minmax(min(100%, 220px), 1fr)` and `minmax(min(100%, 210px), 1fr)` (`CmsPrimitives.tsx:485,543`) | Status banners; `CmsDesignTab.tsx:312` uses `minmax(200px, 1fr)` (narrow-screen guard absent) | `aria-label`, `aria-invalid`, `role="alert"` on hex inputs (`CmsPrimitives.tsx:505,513-514,528`) | `CmsSyncPanel.tsx:14,20,38` holds `#2F4156` Navy color; `/cms` and `/developer` bounce to `/login` on DB error (`cms/page.tsx:17`, `developer/page.tsx:16`) |
| Admin (server mode) | `ServerDashboardShell.tsx:138-144` collapses sidebar to horizontal scroll nav below 768px | `role="alert"`, `role="status"`, retry buttons in `ServerSetup.tsx:72-74`, `ServerAcademic.tsx:98` | `aria-current="page"` (`ServerDashboardShell.tsx:68`) | Duplicate tabs (`Registrations` / `Registration Approvals`, `Directory` / `Academic Setup`); 2 placeholder tabs ("unavailable in server mode"); `window.prompt` on timetable cancel (`ServerAcademic.tsx:150`) |
| Teacher (server mode) | Same `ServerDashboardShell` | Status line `ServerAcademic.tsx:98` | Labels on inputs | Remarks tab always empty for teacher (`read.ts:130`); `onBlur` mark saving (`ServerAcademic.tsx:208`) gives no per-student confirmation; 1 placeholder tab (`Online Classroom`) |
| Student (server mode) | Same `ServerDashboardShell` | Explicit empty states | Labels and `aria-live="polite"` (`ServerAcademic.tsx:98`) | 2 placeholder tabs; overview shows only raw counts (`ServerAcademic.tsx:108-118`); no printable receipt |
| Parent (server mode) | Same `ServerDashboardShell` + child selector (`:89-101`) | Incomplete-setup state when no verified children (`:31-33`) | `<label htmlFor="workspace-child">` | 2 placeholder tabs; overview shows only raw counts |

## 2. Prior browser QA evidence (not re-run in this session)
- Per `docs/CONTEXT.md:62-67` (dated 2026-10-27), `qa:browser` reported 96 axe color-contrast/violation failures across dashboard modules (dev and prod). Those scans targeted the pre-backend Demo dashboard; no equivalent post-backend Playwright axe report exists for `ServerDashboardShell` and the `Server*` modules.
- Status: **Not verified** for current server-mode portals.

## 3. ESLint UI warnings observed this session
`npm run lint` exited 0 with 0 errors and 6 pre-existing `@next/next/no-img-element` warnings, all in Demo-only components:
- `src/components/dashboard/DigitalIdCard.tsx:368`
- `src/components/dashboard/FeesModule.tsx:2226,2499,2658`
- `src/components/dashboard/IdCardManagementModule.tsx:1040,1612`

## 4. Consistency and maintainability issues
1. **Design token vs `AGENTS.md` rule mismatch**: `globals.css:4-29` uses Limestone/Brick/Sage/Ink; `AGENTS.md:18` specifies Navy/Teal/Sky Blue/Beige; `CmsSyncPanel.tsx` mixes Navy into the Limestone CMS.
2. **Cookie key typo**: `CookieConsent.tsx:7` (`aroushh_cookie_preferences_v1`).
3. **Misleading tab labels in server mode**: `"Timetable & Rooms"` has no room field; `"Students & Faculty Directory"` opens setup forms (`ServerSetup`), not a searchable directory; `"Overview & Fee Ledger"` shows fees only.
4. **Placeholder controls visible in production nav**: `"Online Classroom(s)"` and `"Digital Student ID(s)"` appear in all role sidebars (`DashboardShell.tsx:109,113,119,129,137,141,149`) and show only `"This module is currently unavailable in server mode."` (`ServerDashboardShell.tsx:130`).
5. **No React error boundary** inspected for `ServerDashboardShell` (no `error.tsx` listed under `src/app/` in this session's file inventory).
6. **Duplicate `src/components/dashboard/DashboardShell.tsx`**: 4,777 lines bundling both Demo and Server shells in one module (`DashboardShell.tsx:161`).
7. **Console/runtime hazard**: `ServerAcademic.tsx:152` calls `new Date(eventStart).toISOString()` on `datetime-local` input; browsers interpret it in local time (OK in IST, shifts if staff travel/change TZ).
8. **Misattributed notice author**: `read.ts:79` renders teacher name on admin batch notices.
