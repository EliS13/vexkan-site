# Sign-ups and Competition Filters Implementation Plan

**Goal:** Workshop and program sign-ups that are saved, emailed and listed in Excel, plus date and program filters on competitions.

**Architecture:** One server-only `signups` table behind a public POST route and a passcode-gated admin route. Pure logic lives in `src/lib/signups/`. Filters run in the browser over events the page has already fetched.

**Tech Stack:** Next.js 16 route handlers, Supabase REST, Resend REST, fflate.

**Spec:** `docs/superpowers/specs/2026-12-22-signups-and-event-filters-design.md`

**Execution:** Native, in one session. The club asked to start building on approval.

## Constraints

- Never write to the live database or send real email while testing.
- Routes stay out of `/api/*`, which localhost rewrites to the kiosk.
- `src/lib/live/*` is not touched; the tournament runs on it today.

## Review focus

- Two children from one family: both are kept.
- A stale page posting to a workshop that has started: refused, with contact details.
- Text starting with `=`, or holding `<`, `&` or control characters, in Excel.
- Email failing after the save: the row stays and shows "Not emailed".
- From and To entered the wrong way round: treated as the same range.

## Tasks

1. **Rules.** `src/lib/signups/signup.ts`: `parseSignup`, `validateSignup`, `findTarget`. `community.ts`: `workshopIsOpen`.
2. **Storage.** `supabase/migrations/0006_signups.sql`, `src/lib/signups/store.ts`.
3. **Excel and email.** `xlsx.ts: buildXlsx`, `sheet.ts: signupsWorkbook`, `email.ts: sendSignupEmail`, `deliver.ts: deliverSignup`.
4. **Public route and forms.** `(club)/signup/route.ts`, `SignupForm.tsx`, `WorkshopSignup.tsx`; program and community pages.
5. **Admin.** `session.ts`, `(club)/admin/signups/route.ts`, `(club)/admin/signups/excel/route.ts`, `AdminDashboard.tsx`; delete `registration*.ts`.
6. **Filters.** `endsAt` on `LiveEvent`, `src/lib/eventFilter.ts`, `CompetitionList.tsx`, `EventsCalendar.tsx`.
7. **Verify.** Tests, lint, build, browser at phone and desktop width; setup steps in `DEPLOY.md`.
