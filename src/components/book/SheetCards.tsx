"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { SHEETS, sheetHref, whenToUse, getSheet } from "@/content/book/worksheets";
import { download } from "@/lib/download";
import { makeBackup, readBackup } from "@/lib/book/backup";
import { sheetProgress, type SheetState } from "@/lib/book/sheetState";
import { readSheets, useSheet, useUnsaved, writeSheet } from "@/lib/book/sheetStore";
import { ActionButton } from "@/components/club/Button";
import { SheetLetter } from "./SheetLetter";

const CHIP = "inline-block rounded-lg px-2.5 py-1 text-xs font-semibold";

export function SheetCards() {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {SHEETS.map((s) => (
        <SheetCard key={s.slug} slug={s.slug} />
      ))}
    </ul>
  );
}

function SheetCard({ slug }: { slug: string }) {
  const sheet = getSheet(slug)!;
  const progress = sheetProgress(useSheet(slug).state);

  return (
    <li>
      <Link
        href={sheetHref(sheet)}
        className="lift lift-hover group flex h-full gap-4 rounded-xl border bg-surface p-5"
        style={{ borderColor: "var(--line)" }}
      >
        <SheetLetter letter={sheet.letter} />
        <span className="min-w-0">
          <span className="block font-serif text-lg font-semibold leading-snug tracking-[-0.02em] group-hover:text-[var(--purple-text)]">{sheet.title}</span>
          <span className="mt-1 block text-[15px] leading-relaxed text-[var(--ink-body)]">{whenToUse(sheet)}</span>
          <span className="mt-3 block">
            {progress === "done" ? (
              <span className={`${CHIP} text-white`} style={{ background: "var(--purple)" }}>
                ✓ Done
              </span>
            ) : progress === "started" ? (
              <span className={CHIP} style={{ background: "var(--purple-bg)", color: "var(--purple-text)" }}>
                Started
              </span>
            ) : (
              <span className="text-xs font-semibold text-muted">Not started</span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Moves work to another device with a file, so nobody needs an account. */
export function Backup() {
  const picker = useRef<HTMLInputElement>(null);
  const unsaved = useUnsaved();
  const [message, setMessage] = useState("");
  const [waiting, setWaiting] = useState<Record<string, SheetState> | null>(null);

  const names = (slugs: string[]) =>
    slugs.map((slug) => `${getSheet(slug)!.letter}, ${getSheet(slug)!.title}`).join("; ");

  function save() {
    const sheets = readSheets(SHEETS.map((s) => s.slug));
    if (Object.values(sheets).every((s) => sheetProgress(s) === "new")) {
      setMessage("Nothing to back up yet. Fill in a worksheet first.");
      return;
    }
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    download(`worksheets-backup-${day}.json`, makeBackup(sheets, now.toISOString()), "application/json");
    setMessage("Backup file saved to your downloads.");
  }

  function restore(sheets: Record<string, SheetState>) {
    for (const [slug, state] of Object.entries(sheets)) writeSheet(slug, state);
    setWaiting(null);
    const n = Object.keys(sheets).length;
    setMessage(`Restored ${n} ${n === 1 ? "worksheet" : "worksheets"}.`);
  }

  async function open(file: File) {
    setWaiting(null);
    let text = "";
    try {
      text = await file.text();
    } catch {
      setMessage("That file couldn’t be opened. Try again.");
      return;
    }
    const result = readBackup(text);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    const mine = readSheets(Object.keys(result.sheets));
    const clash = Object.values(mine).some((s) => sheetProgress(s) !== "new");
    if (clash) {
      setMessage("");
      setWaiting(result.sheets);
    } else restore(result.sheets);
  }

  const replaced = waiting
    ? Object.entries(readSheets(Object.keys(waiting)))
        .filter(([, s]) => sheetProgress(s) !== "new")
        .map(([slug]) => slug)
    : [];

  return (
    <section aria-labelledby="backup" className="mt-12 max-w-2xl">
      <h2 id="backup" className="text-2xl font-semibold">
        Keep your work safe
      </h2>
      <p className="mt-2 text-base leading-relaxed text-[var(--ink-body)]">
        Your answers are only in this browser. Clearing your browser erases them, and some browsers do that on their own
        after a week or so away. Print what matters, or save a backup file. The same file moves your work to another
        device.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <ActionButton variant="secondary" onClick={save}>
          Save a backup file
        </ActionButton>
        <ActionButton variant="secondary" onClick={() => picker.current?.click()}>
          Open a backup file
        </ActionButton>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          aria-label="Choose a backup file"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            /* Cleared so choosing the same file twice still counts as a choice. */
            e.target.value = "";
            if (file) void open(file);
          }}
        />
      </div>
      {waiting && (
        <div role="alert" className="mt-4 rounded-lg p-4" style={{ background: "var(--amber-bg)" }}>
          <p className="text-base font-semibold">This will replace what you have on: {names(replaced)}.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <ActionButton variant="secondary" onClick={() => setWaiting(null)}>
              Keep mine
            </ActionButton>
            <ActionButton onClick={() => restore(waiting)}>Use the backup</ActionButton>
          </div>
        </div>
      )}
      <p role="status" className="mt-3 text-base font-semibold">
        {unsaved ? "This browser isn’t letting us save. Print your work before you close the page." : message}
      </p>
    </section>
  );
}
