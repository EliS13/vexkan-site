# Built to Compete companion: plan

Spec: `docs/superpowers/specs/2026-12-24-built-to-compete-companion-design.md`

Rules that apply to every step: `/guide` never moves. Worksheet wording is exact.
No server ever sees an answer. Nothing outside the guide changes appearance.

1. **Content** `src/content/book/{book,worksheets,chapters,links,words,helper}.ts`,
   with tests for counts, unique ids, onward links, and valid letters.
2. **Logic** `src/lib/book/{sheetState,maths,backup}.ts`, tests first.
3. **Store** `src/lib/book/sheetStore.ts`: localStorage, memory fallback, other tabs.
4. **Worksheet** `src/components/book/{Worksheet,PrintSheet}.tsx`, then the index
   and `[name]` pages.
5. **Landing, links, words**, `BookButton`, `TryIt`.
6. **Helper**: book card on every answer, and an answer when no topic matches.
7. **Chrome**: nav tabs, footer notice, account page, sitemap, tools cross-links.
8. **Verify**: brief text matches the data word for word; 13 sheets, blank and filled, print
   on one page; phone width; refresh; offline after load; other pages unchanged.

## Most likely to bite

- Storage blocked or full: typing still works and the page says it is not saving.
- The same sheet open in two tabs: neither overwrites the other with old answers.
- Times such as `1:05`, or lower-is-better numbers, in Driver Sections.
- Very long answers: print shrinks to stay on one page.
- A backup file that is damaged, or is some other JSON file.
