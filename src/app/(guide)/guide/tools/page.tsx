import Link from "next/link";
import { sheetByLetter, sheetHref } from "@/content/book/worksheets";
import { tools } from "@/content/tools";

export const metadata = { title: "Tools — Built to Compete" };

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">Interactive Tools</h1>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {tools.map((t) => (
          <div key={t.id} className="lift rounded-xl border bg-surface p-6" style={{ borderColor: "var(--line)" }}>
            <h2 className="text-lg font-semibold leading-tight">
              <Link
                href={t.href}
                className="inline-flex min-h-11 items-center text-[var(--purple-text)] underline underline-offset-4"
              >
                {t.title}
              </Link>
            </h2>
            <p className="text-[15px] text-[var(--ink-body)]">
              Goes with{" "}
              {t.sheets.map((letter, i) => (
                <span key={letter}>
                  {i > 0 && (i === t.sheets.length - 1 ? " and " : ", ")}
                  <Link
                    href={sheetHref(sheetByLetter(letter))}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    worksheet {letter}, {sheetByLetter(letter).title}
                  </Link>
                </span>
              ))}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
