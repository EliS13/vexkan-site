import Link from "next/link";
import { BookButton } from "@/components/book/BookButton";
import { TryIt } from "@/components/book/TryIt";
import { Button } from "@/components/club/Button";
import { book } from "@/content/book/book";
import { CHAPTERS } from "@/content/book/chapters";

const inline =
  "inline-flex min-h-11 items-center font-semibold text-[var(--purple-text)] underline underline-offset-4";

export default function GuideHome() {
  return (
    <>
      {/* The club home page's hero. The book's QR code opens here, so the three things it promises come first. */}
      <section className="tile-grid relative overflow-hidden border-b" style={{ borderColor: "var(--line)" }}>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(80% 60% at 22% 18%, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.35) 45%, rgba(244,242,239,0) 75%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-5 py-12 sm:py-24">
          <h1 className="text-[clamp(2.75rem,7vw,4.5rem)] font-bold leading-[0.98] tracking-[-0.035em]">
            {book.title}
          </h1>
          <p className="club-lead mt-5 max-w-xl">
            Free worksheets, links and tools to go with the book by {book.author}.
          </p>
          <nav aria-label="Start here" className="mt-8">
            <ul className="flex flex-wrap gap-3">
              <li className="flex">
                <Button href="/guide/worksheets" size="lg">Worksheets</Button>
              </li>
              <li className="flex">
                <Button href="/guide/links" size="lg" variant="secondary">Links</Button>
              </li>
              <li className="flex">
                <Button href="/guide/tools" size="lg" variant="secondary">Tools</Button>
              </li>
            </ul>
          </nav>
          <div className="mt-3">
            <BookButton size="lg" />
          </div>
        </div>
      </section>

      <section style={{ background: "var(--purple-bg)" }}>
        <ul className="mx-auto flex max-w-6xl flex-col px-5 py-4 sm:flex-row sm:gap-10">
          <li>
            Stuck on something?{" "}
            <Link href="/guide/ask" className={inline}>
              Ask for next steps
            </Link>
          </li>
          <li>
            Don’t know a word?{" "}
            <Link href="/guide/words" className={inline}>
              Look it up
            </Link>
          </li>
        </ul>
      </section>

      <section aria-labelledby="inside" className="py-16 sm:py-20" style={{ background: "var(--surface)" }}>
        <div className="mx-auto max-w-6xl px-5">
          <h2 id="inside" className="text-3xl font-semibold sm:text-4xl">
            What’s in the book
          </h2>
          {CHAPTERS.map((c) => (
            <article
              key={c.id}
              id={c.id}
              className="mt-10 grid scroll-mt-24 gap-x-6 border-t pt-10 sm:grid-cols-[4rem_1fr]"
              style={{ borderColor: "var(--line)" }}
            >
              {/* The printed chapter number. */}
              <p
                aria-hidden="true"
                className="font-serif text-4xl font-bold leading-none sm:text-5xl"
                style={{ color: "var(--purple)" }}
              >
                {c.number}
              </p>
              <div className="max-w-2xl space-y-4">
                <h3 className="text-2xl font-semibold leading-tight">
                  {c.number && <span className="sr-only">Chapter {c.number}: </span>}
                  {c.id === "opening" && "Opening: "}
                  {c.title}
                </h3>
                <p className="club-lead">{c.intro}</p>
                <TryIt sheets={c.sheets} />
                <p className="text-[var(--ink-body)]">
                  The full story is in <em>{book.title}</em>.
                </p>
                <p>
                  <BookButton />
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
