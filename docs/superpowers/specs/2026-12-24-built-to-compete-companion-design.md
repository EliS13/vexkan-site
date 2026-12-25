# The online companion to Built to Compete

Status: approved by Eli on 2026-12-24, then changed the same day to match Eli's
updated brief (all 13 sheets rewritten). To be shown at phone width before it goes live.

## Intent

The printed book carries a QR code to `https://vexkan.ca/guide` and promises
every link, every worksheet and the free tools there. The site gives those away
and sells the book without locking anything. Readers are mostly Grades 5 to 8.

## Design

- Book content is data in `src/content/book/`: worksheets, chapters, links, words.
- A worksheet is a list of blocks. One component draws it on screen and one draws
  it for paper, so saving, printing and totals are written once.
- Answers stay in this browser. Worksheets have their own store, on purpose: the
  notebook's store copies to Supabase whenever accounts are switched on.
- `/guide/worksheets` shows each sheet as not started, started or done. A backup
  file moves work to another device.
- "Print all worksheets" opens `public/Built to Compete worksheets.pdf`. That file is
  made from the site's own blank sheets. Replace it under the same name when the
  sheets change or when the book's own PDF is ready.
- Sketch boxes can hold a photo. It is shrunk in the browser, which also drops its
  location data, and it is saved with the answers. It is never sent.
- Accounts are not switched on. Their code stays, but the button is hidden and
  `/guide/account` says no account is needed until the two keys are set.
- `BOOK_URL` in `src/content/book/book.ts` is the only place for the buy link.
  Blank or not an https address means "Coming soon".
- The helper at `/guide/ask` adds the matching worksheet and chapter to every
  answer. It never says a chapter covers something its intro does not mention.
- Resources use the club site's own colours, fonts and buttons (Eli, 2026-12-25). This
  replaces the brief's black, orange and EB Garamond, which looked like a different
  website. Buttons come from `src/components/club/Button.tsx`. Boxes you type in have a
  darker outline than the club's, for 3:1 contrast. Solid green is for "Try it" only.

## Not included

Accounts, a service worker, more than one copy of a sheet, drawing on screen.

## Approaches

- **Sheets as data with one renderer. Chosen.**
- **Fillable PDFs.** Poor on phones, no saving in the browser, no totals.
- **Thirteen hand-built pages.** The same saving and printing code thirteen times.
