# Workshop and program sign-ups, and competition filters

Status: waiting for approval. Items marked **(proposed)** are the builder's
calls, not something the club asked for.

## Intent

The club wants to know who is coming to a workshop and who wants to join a
program, and to be able to follow up with them. Competitions get no sign-up,
because teams register for those on events.vex.com. They get filters instead.

## Goals

- An "I'm coming" form on every upcoming workshop.
- An Excel file per workshop listing everyone who signed up.
- A sign-up form on every program page.
- Every sign-up is emailed to admin@vexkan.ca.
- Competitions can be filtered by date range and by VEX IQ or V5RC.

## Non-goals

- Registering teams for VEX events.
- Payments, capacity limits and waitlists.
- Confirmation emails to families **(proposed)**. A public form that emails any
  address typed into it can be used to send spam in the club's name.

## Must not happen

- A sign-up is lost while the family is told it worked.
- Anyone outside the club can read children's names or parents' contact details.

## What exists today

- `/admin`, `src/lib/registration.ts` and `src/lib/registrationsApi.ts` remain
  from an earlier form. On the live site `/admin` says Supabase is not
  configured, because it relies on `NEXT_PUBLIC_SUPABASE_*` keys that are not set.
- The kiosk and live scores reach Supabase from the server, through `rest()` in
  `src/lib/kiosk/supabaseStore.ts`.
- `/live/admin` is protected by a passcode and a signed cookie
  (`src/lib/live/session.ts`).
- `upcomingWorkshops` in `src/content/club/community.ts` is empty.
- `LiveEvent` in `src/lib/vexEvents.ts` keeps an event's start but not its end.

## Approaches

- **A. The site makes the Excel file. Chosen by the club on 2026-12-22.**
  Sign-ups are saved, then emailed with a fresh Excel list. Edits made in Excel
  do not carry into the next copy.
- **B. One live Excel file in OneDrive.** Notes could sit beside names, but it
  needs more Microsoft setup and stops recording if the connection breaks.
- **C. Microsoft Forms.** Quickest, but it leaves the site and needs a new form
  for every workshop.

## Design

### Forms

Both forms ask for student first and last name, grade, parent or guardian name,
email, phone and optional notes. Nothing else is collected.

- **Workshop:** an "I'm coming" button on the workshop card opens the form.
  Afterwards, "Sign up another child" keeps the parent's details. It closes when
  the workshop starts.
- **Program:** the form sits at the bottom of the program page, below the cost
  section, and a button at the top links to it. The Foundation Class says "Sign
  up". Teams chosen by selection say "Register interest".
- The success message says the club will be in touch. It never says a place is
  confirmed.

### Saving

- A new `signups` table in the Supabase project the kiosk already uses: kind
  (workshop or program), slug, the form fields, status, created time and emailed
  time.
- Row level security is on with no policies, so only the server can touch it.
- The server validates every field, and checks that the workshop or program
  exists and is open.
- A hidden trap field and a per-address rate limit hold back spam **(proposed)**.

### Email

- The row is saved first, then the email is sent. If saving fails, the family
  sees an error with the club's email and phone. If only the email fails, the
  family sees success and the row shows "not emailed" in `/admin`.
- Workshop emails attach that workshop's full Excel list. Program emails contain
  the details, with no attachment.
- Reply-To is the parent's address, so pressing Reply writes to the family.
- Sent with Resend, from a subdomain such as `signups@send.vexkan.ca`
  **(proposed)**. The records for vexkan.ca's existing Microsoft mail are not
  touched.

### Admin page

- `/admin` is rebuilt on the server connection, behind its own passcode,
  `SIGNUPS_ADMIN_PASSCODE` **(proposed)**. It replaces the version that cannot
  work on the live site.
- It lists sign-ups by workshop or program, downloads Excel, sets a status
  (new, contacted, enrolled, withdrawn) and deletes a row.
- The old browser-side registration code is removed once nothing uses it.

### Competition filters

- One bar above the competitions on the home page: All, VEX IQ or V5RC, then
  From and To dates, a Clear button and a count of matches.
- It filters both the Alberta list and Signature Events **(proposed)**.
- An event matches if any of its days falls in the range, so `LiveEvent` gains
  an end date.
- No matches says so. That must look different from VEX being unreachable.

## Testing

- Unit tests: validation, open and closed workshops, the Excel contents, date
  overlap, and save-then-email failure handling.
- Browser checks on a phone and a desktop width.
- Localhost can reach the club's live database, so form tests run against an
  isolated store and a fake email sender, never the live ones.

## Setup only the club can approve

1. A Resend account, added through Vercel.
2. DNS records for the sending subdomain.
3. Running the new table's migration on the live database.
4. A passcode for `/admin`.

Without these the forms must show the club's email and phone, not pretend to work.

## Left to the builder

The Excel library, component structure, and exact spacing and wording within
the site's existing style.
