import Link from "next/link";
import { sheetByLetter, sheetHref, type SheetLetter } from "@/content/book/worksheets";

/** The green box. The only green on the book's pages, so it always means "do this". */
export function TryIt({ sheets }: { sheets: SheetLetter[] }) {
  if (sheets.length === 0) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-4 py-2 text-base"
      style={{ background: "var(--teal-bg)", borderColor: "var(--teal)", color: "var(--teal-text)" }}
    >
      <strong>Try it</strong>
      {sheets.map((letter) => {
        const sheet = sheetByLetter(letter);
        return (
          <Link
            key={letter}
            href={sheetHref(sheet)}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Worksheet {letter}: {sheet.title}
          </Link>
        );
      })}
    </div>
  );
}
