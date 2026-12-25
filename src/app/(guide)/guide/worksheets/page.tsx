import type { Metadata } from "next";
import { Backup, SheetCards } from "@/components/book/SheetCards";
import { buttonLook } from "@/components/club/Button";
import { WORKSHEETS_PDF } from "@/content/book/book";

export const metadata: Metadata = {
  title: "Worksheets — Built to Compete",
  description: "All 13 worksheets from Built to Compete. Fill them in on screen, print them, or print them blank. Free.",
};

const print = buttonLook();

export default function WorksheetsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">Worksheets</h1>
      <p className="club-lead mt-3 max-w-2xl">
        All 13 worksheets from the book. Fill them in here, print them, or print them blank. You don’t need an account.
      </p>
      {/* A plain link: it is a file, not a page of this site. */}
      <a
        href={`/${encodeURIComponent(WORKSHEETS_PDF)}`}
        target="_blank"
        rel="noopener"
        className={`${print.className} mt-5 min-h-11`}
        style={print.style}
      >
        Print all worksheets
        <span className="sr-only"> (PDF, opens in a new tab)</span>
      </a>
      <div className="mt-8">
        <SheetCards />
      </div>
      <Backup />
    </div>
  );
}
