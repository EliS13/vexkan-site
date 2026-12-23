# Changing the site's photos from /admin

Status: approved by the club on 2026-12-23. To be shown to the club before it is pushed.

## Intent

Eli wants to change the website's photographs without asking a developer.
Photographs only for now; text may follow.

## Design

- `/admin` gets two tabs, Sign-ups and Photos, behind the passcode it already has.
- Every place a photograph appears is a named spot in `src/lib/photos/slots.ts`,
  holding its label, crop, how many photographs it takes, and its originals from
  `src/content/club/photos.ts`.
- A changed spot is one row in `site_photos`. No row means the originals, so
  putting them back is deleting the row.
- Single photographs can be replaced. Slideshows can be added to, reordered and
  trimmed. Rows of three always hold three.
- Every photograph needs a description. Replacing one clears the old
  description, which would no longer be true.
- Photographs are resized in the browser before upload, which also drops the
  location a phone stores in them.
- Files live in a private bucket, `site-photos`, and are served by the site at
  `/site-photos/<id>.jpg`. Removing a photograph from its last spot deletes the file.
- Pages stay static and are refreshed when a change is saved. If the database
  cannot be reached and nothing is cached, a page shows its originals.

## Not included

Text, the logo, event flyers, the kiosk, and the photographs inside the awards
timeline, which are each tied to one award.

## Approaches

- **Own page on the existing Supabase. Chosen.** No new account.
- **Editing in place on the live pages.** Nicer, but much more to build and break.
- **A hosted editor such as Sanity.** Another account and another login.
