import Link from "next/link";
import { book } from "@/content/book/book";
import { chapterName, getChapter } from "@/content/book/chapters";
import type { BookPointer } from "@/content/book/helper";
import { BookButton } from "./BookButton";
import { TryIt } from "./TryIt";

/** The book's part of a helper answer: a free worksheet first, then where to read more. */
export function BookAnswer({ pointer }: { pointer: BookPointer }) {
  const chapter = pointer.chapterId ? getChapter(pointer.chapterId) : undefined;

  return (
    <section aria-label={`From ${book.title}`} className="rounded-xl p-5" style={{ background: "var(--purple-bg)" }}>
      <h2 className="text-xl font-semibold leading-tight">
        {chapter ? (
          <Link href={`/guide#${chapter.id}`} className="hover:text-[var(--purple-text)] underline underline-offset-4">
            {chapterName(chapter)}
          </Link>
        ) : (
          `More in ${book.title}`
        )}
      </h2>
      <p className="mt-2 text-base leading-relaxed text-[var(--ink-body)]">
        {chapter ? chapter.intro : "A book about building, testing and competing with VEX IQ and V5RC robots."}
      </p>
      <div className="mt-4">
        <TryIt sheets={pointer.sheets} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-base">
          The full story is in <em>{book.title}</em>.
        </p>
        <BookButton />
      </div>
    </section>
  );
}
