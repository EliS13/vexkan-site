"use client";

import { useId, useState } from "react";
import { searchWords, WORDS } from "@/content/book/words";

export function WordSearch() {
  const [query, setQuery] = useState("");
  const id = useId();
  const found = searchWords(query);

  return (
    <>
      <label htmlFor={id} className="mt-8 block text-sm font-medium text-[var(--ink-body)]">
        Search for a word
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoComplete="off"
        className="mt-1.5 min-h-11 w-full rounded-lg border bg-surface px-3.5 py-2.5 text-base"
        style={{ borderColor: "var(--field-line)" }}
      />
      <p role="status" className="mt-2 text-sm text-muted">
        {!query.trim()
          ? `${WORDS.length} words`
          : found.length === 0
            ? "No match. Try a shorter word, or clear the box to see them all."
            : `${found.length} of ${WORDS.length} words`}
      </p>
      <dl className="mt-4">
        {found.map((w) => (
          <div
            key={w.word}
            className="grid gap-x-6 border-t py-4 sm:grid-cols-[12rem_1fr]"
            style={{ borderColor: "var(--line)" }}
          >
            <dt className="font-serif text-lg font-semibold leading-snug tracking-[-0.02em]">{w.word}</dt>
            <dd className="text-[var(--ink-body)]">{w.meaning}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
