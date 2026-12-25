import type { Metadata } from "next";
import Link from "next/link";
import { LINK_GROUPS, siteName } from "@/content/book/links";
import { book } from "@/content/book/book";

export const metadata: Metadata = {
  title: "Links — Built to Compete",
  description: "Every link printed in Built to Compete, grouped and ready to tap.",
};

const row = "flex min-h-14 flex-col justify-center px-5 py-3 hover:bg-[var(--neutral-bg)]";

export default function LinksPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">Links</h1>
      <p className="club-lead mt-3 max-w-2xl">
        Every link in the book, so you don’t have to type them. Always check the current game manual for the rules.
      </p>
      {LINK_GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={g.id} className="mt-10">
          <h2 id={g.id} className="text-xl font-semibold">
            {g.title}
          </h2>
          <ul
            className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-xl border bg-surface"
            style={{ borderColor: "var(--line)" }}
          >
            {g.links.map((l) => {
              const text = (
                <>
                  <span className="font-semibold leading-snug text-[var(--purple-text)] underline underline-offset-4">{l.name}</span>
                  <span className="text-sm text-muted">{siteName(l.url)}</span>
                </>
              );
              return (
                <li key={l.url}>
                  {l.url === book.guideUrl ? (
                    <Link href="/guide" className={row}>
                      {text}
                    </Link>
                  ) : (
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={row}
                    >
                      {text}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
