import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SheetLetter } from "@/components/book/SheetLetter";
import { Worksheet } from "@/components/book/Worksheet";
import { chapterName, chaptersForSheet } from "@/content/book/chapters";
import { getSheet, sheetByLetter, sheetHref, SHEETS, whenToUse } from "@/content/book/worksheets";
import { tools } from "@/content/tools";

export function generateStaticParams() {
  return SHEETS.map((s) => ({ name: s.slug }));
}

/* No `dynamicParams = false`: see the note in programs/[slug]/page.tsx. */

type Props = { params: Promise<{ name: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sheet = getSheet((await params).name);
  if (!sheet) return {};
  return {
    title: `${sheet.title}, worksheet ${sheet.letter} — Built to Compete`,
    description: `${whenToUse(sheet)} Fill it in on screen or print it. Free.`,
  };
}

const link = "inline-flex min-h-11 items-center font-semibold text-[var(--purple-text)] underline underline-offset-4";

export default async function WorksheetPage({ params }: Props) {
  const sheet = getSheet((await params).name);
  if (!sheet) notFound();

  const next = sheet.next && sheetByLetter(sheet.next.letter);
  const matching = tools.filter((t) => t.sheets.includes(sheet.letter));

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:py-12">
      <Link href="/guide/worksheets" className={`${link} text-sm`}>
        All worksheets
      </Link>
      <div className="mt-2 flex items-start gap-4">
        <SheetLetter letter={sheet.letter} size="lg" />
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
            <span className="sr-only">Worksheet {sheet.letter}: </span>
            {sheet.title}
          </h1>
          <p className="mt-1 leading-snug text-[var(--ink-body)]">{whenToUse(sheet)}</p>
        </div>
      </div>

      <div className="mt-6">
        <Worksheet sheet={sheet} />
      </div>

      <section aria-labelledby="more" className="mt-12 border-t pt-6 text-base" style={{ borderColor: "var(--line)" }}>
        <h2 id="more" className="text-xl font-semibold">
          Goes with this sheet
        </h2>
        <ul className="mt-2">
          {next && (
            <li>
              {sheet.next!.why}:{" "}
              <Link href={sheetHref(next)} className={link}>
                Worksheet {next.letter}, {next.title}
              </Link>
            </li>
          )}
          {chaptersForSheet(sheet.letter).map((c) => (
            <li key={c.id}>
              In the book:{" "}
              <Link href={`/guide#${c.id}`} className={link}>
                {chapterName(c)}
              </Link>
            </li>
          ))}
          {matching.map((t) => (
            <li key={t.id}>
              Free tool:{" "}
              <Link href={t.href} className={link}>
                {t.title}
              </Link>
            </li>
          ))}
          <li>
            Stuck?{" "}
            <Link href="/guide/ask" className={link}>
              Ask for next steps
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
