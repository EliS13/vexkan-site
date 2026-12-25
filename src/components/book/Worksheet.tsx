"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getTable, rowLabel, type Block, type Box, type Cell, type Sheet, type TableBlock } from "@/content/book/worksheets";
import { betterFor, calculate, countPasses } from "@/lib/book/maths";
import { shrinkPhoto } from "@/lib/book/photo";
import { LIMITS, photoKey, sheetProgress } from "@/lib/book/sheetState";
import { useSheet, useUnsaved } from "@/lib/book/sheetStore";
import { ActionButton } from "@/components/club/Button";
import { PrintSheet } from "./PrintSheet";

type Values = Record<string, string>;
type SetValue = (key: string, value: string) => void;

const BOX =
  "block w-full min-w-0 rounded-lg border bg-surface px-3 py-2 text-base leading-normal text-[var(--foreground)]";
const BOX_LINE = { borderColor: "var(--field-line)" };

export function Worksheet({ sheet }: { sheet: Sheet }) {
  const { state, set, setDone, clear } = useSheet(sheet.slug);
  const unsaved = useUnsaved();
  const [blank, setBlank] = useState(false);

  /*
   * Back to the filled-in version once the print window is finished with, so
   * the browser's own print command never prints a blank by surprise. The wait
   * is for phones, which report "finished" while still drawing the preview.
   */
  useEffect(() => {
    if (!blank) return;
    let timer: ReturnType<typeof setTimeout>;
    const done = () => {
      timer = setTimeout(() => setBlank(false), 1000);
    };
    window.addEventListener("afterprint", done);
    return () => {
      window.removeEventListener("afterprint", done);
      clearTimeout(timer);
    };
  }, [blank]);

  function print(asBlank: boolean) {
    /* The paper version has to be on the page before the print window opens. */
    flushSync(() => setBlank(asBlank));
    window.print();
  }

  const done = state.done;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton onClick={() => print(false)}>Print</ActionButton>
        <ActionButton variant="secondary" onClick={() => print(true)}>
          Print blank
        </ActionButton>
        <p role="status" className="text-base text-muted">
          {unsaved
            ? "This browser isn’t letting us save. Print before you close this page."
            : "Saves as you type, in this browser only."}
        </p>
      </div>

      <form
        onSubmit={(e) => e.preventDefault()}
        autoComplete="off"
        aria-label={`Worksheet ${sheet.letter}: ${sheet.title}`}
        className="-mx-5 mt-6 space-y-6 border-y bg-surface px-5 py-6 sm:mx-0 sm:rounded-xl sm:border sm:p-8"
        style={{ borderColor: "var(--line)" }}
      >
        {sheet.blocks.map((b, i) => (
          <ScreenBlock key={i} block={b} sheet={sheet} values={state.values} set={set} />
        ))}
      </form>

      <div className="mt-6 flex flex-wrap items-start gap-3">
        <ActionButton variant={done ? "primary" : "secondary"} aria-pressed={done} onClick={() => setDone(!done)}>
          {done ? "✓ Done" : "Mark as done"}
        </ActionButton>
        <ClearSheet disabled={sheetProgress(state) === "new"} onClear={clear} />
      </div>

      <PrintSheet sheet={sheet} values={blank ? {} : state.values} />
    </div>
  );
}

function ClearSheet({ disabled, onClear }: { disabled: boolean; onClear: () => void }) {
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const question = useId();

  /* Focus goes to the safe answer, so Enter twice never wipes a sheet. */
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);

  function close() {
    flushSync(() => setAsking(false));
    start.current?.focus();
  }

  if (!asking) {
    return (
      <ActionButton
        ref={start}
        variant="secondary"
        aria-disabled={disabled}
        onClick={() => !disabled && setAsking(true)}
      >
        Clear this sheet
      </ActionButton>
    );
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={question}
      className="flex flex-wrap items-center gap-3 rounded-lg p-3"
      style={{ background: "var(--amber-bg)" }}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <p id={question} className="text-base font-semibold">
        Erase everything on this sheet?
      </p>
      <ActionButton ref={keep} variant="secondary" onClick={close}>
        Keep it
      </ActionButton>
      <ActionButton
        onClick={() => {
          onClear();
          close();
        }}
      >
        Erase it
      </ActionButton>
    </div>
  );
}

function ScreenBlock({
  block: b,
  sheet,
  values,
  set,
}: {
  block: Block;
  sheet: Sheet;
  values: Values;
  set: SetValue;
}) {
  const base = useId();

  switch (b.kind) {
    case "fields":
      return (
        <div className="grid grid-cols-2 items-end gap-x-3 gap-y-4 max-md:[&>*:last-child:nth-child(odd)]:col-span-2 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
          {b.fields.map((f) => (
            <div key={f.id} className="min-w-0">
              <label htmlFor={base + f.id} className="mb-1 block text-base font-semibold">
                {f.label}
              </label>
              <input
                id={base + f.id}
                type="text"
                maxLength={LIMITS.field}
                className={`${BOX} min-h-11`}
                style={BOX_LINE}
                value={values[f.id] ?? ""}
                onChange={(e) => set(f.id, e.target.value)}
              />
            </div>
          ))}
        </div>
      );
    case "safety":
      return (
        <p
          className="rounded-lg px-4 py-3 text-base font-semibold leading-relaxed"
          style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
        >
          {b.text}
        </p>
      );
    case "tip":
      return (
        <p className="text-base leading-relaxed">
          <strong>Tip:</strong> {b.text}
        </p>
      );
    case "boxes":
      return (
        <div className="grid gap-6 md:auto-cols-fr md:grid-flow-col md:gap-4">
          {b.boxes.map((box) =>
            box.count ? (
              <CountBox key={box.id} box={box} count={box.count} sheet={sheet} values={values} />
            ) : (
              <WritingBox key={box.id} box={box} values={values} set={set} />
            )
          )}
        </div>
      );
    case "checks":
      return (
        <fieldset>
          <legend className="mb-1 text-base font-semibold">{b.label}</legend>
          <div className="flex flex-wrap gap-x-6">
            {b.options.map((o, i) => (
              <Tick
                key={o}
                label={o}
                on={Boolean(values[`${b.id}.${i}`])}
                onChange={(on) => set(`${b.id}.${i}`, on ? "1" : "")}
              />
            ))}
          </div>
        </fieldset>
      );
    case "table":
      return <ScreenTable table={b} values={values} set={set} />;
  }
}

function WritingBox({ box, values, set }: { box: Box; values: Values; set: SetValue }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col">
      <label htmlFor={id} className="block text-base font-semibold">
        {box.label}
      </label>
      {box.hint && (
        <p id={`${id}-hint`} className="text-base leading-snug text-muted">
          {box.hint}
        </p>
      )}
      {box.sketch && (
        <Photo label={box.label} value={values[photoKey(box.id)]} onChange={(v) => set(photoKey(box.id), v)} />
      )}
      {/* Pushed to the bottom, so boxes in a row line up when only one of them has a hint. */}
      <div className="mt-auto pt-1">
        <Growing
          id={id}
          describedBy={box.hint ? `${id}-hint` : undefined}
          rows={3}
          max={LIMITS.box}
          value={values[box.id]}
          onChange={(v) => set(box.id, v)}
        />
      </div>
    </div>
  );
}

function CountBox({
  box,
  count,
  sheet,
  values,
}: {
  box: Box;
  count: NonNullable<Box["count"]>;
  sheet: Sheet;
  values: Values;
}) {
  const id = useId();
  const table = getTable(sheet, count.table);
  const found = table && countPasses(table, count.column, values);
  return (
    <div>
      <p id={id} className="text-base font-semibold">
        {box.label}
      </p>
      <output aria-labelledby={id} className="block text-5xl font-bold leading-tight tabular-nums">
        {found?.passes ?? 0}
      </output>
      <p className="text-base text-muted">Counted from your ticks</p>
    </div>
  );
}

/** A picture of a paper sketch or the real part. Kept in this browser with the rest of the sheet. */
function Photo({ label, value, onChange }: { label: string; value?: string; onChange: (value: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  async function add(file: File) {
    setMessage("Adding your photo…");
    try {
      onChange(await shrinkPhoto(file));
      setMessage("");
    } catch {
      setMessage("That photo couldn’t be opened. Try a different one.");
    }
  }

  return (
    <div className="py-2">
      {value && (
        /* A photo from this browser's own storage, so there is nothing for next/image to fetch or resize. */
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={value}
          alt={`Your photo for ${label}`}
          className="mb-2 max-h-80 w-full rounded-lg border object-contain"
          style={BOX_LINE}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <ActionButton
          variant="secondary"
          aria-label={`${value ? "Change" : "Add a"} photo: ${label}`}
          onClick={() => picker.current?.click()}
        >
          {value ? "Change photo" : "Add a photo"}
        </ActionButton>
        {value && (
          <ActionButton variant="secondary" aria-label={`Remove photo: ${label}`} onClick={() => onChange("")}>
            Remove
          </ActionButton>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        aria-label={`Choose a photo: ${label}`}
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          /* Cleared so choosing the same photo twice still counts as a choice. */
          e.target.value = "";
          if (file) void add(file);
        }}
      />
      <p role="status" className="text-base font-semibold">
        {message}
      </p>
    </div>
  );
}

/** A box that gets taller as it fills. Browsers without that feature scroll instead. */
function Growing({
  id,
  label,
  describedBy,
  rows,
  max,
  value = "",
  onChange,
}: {
  id?: string;
  label?: string;
  describedBy?: string;
  rows: number;
  max: number;
  value?: string;
  onChange: (value: string) => void;
}) {
  return (
    <textarea
      id={id}
      aria-label={label}
      aria-describedby={describedBy}
      rows={rows}
      maxLength={max}
      className={`${BOX} field-sizing-content resize-y`}
      style={{ ...BOX_LINE, minHeight: rows === 1 ? "2.75rem" : "6rem" }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Tick({
  label,
  hiddenLabel,
  on,
  onChange,
}: {
  label?: string;
  hiddenLabel?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-3 text-base font-semibold">
      <input
        type="checkbox"
        aria-label={hiddenLabel}
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="h-6 w-6 shrink-0"
        style={{ accentColor: "var(--purple)" }}
      />
      {label}
    </label>
  );
}

const BETTER = [
  { value: "more", label: "Higher (points)" },
  { value: "less", label: "Lower (time or misses)" },
] as const;

function AskBetter({ table, values, set }: { table: TableBlock; values: Values; set: SetValue }) {
  const better = betterFor(table, values);
  const id = useId();
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
      <p id={id} className="text-base font-semibold">
        In your numbers, which is better?
      </p>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {BETTER.map((o) => (
          <ActionButton
            key={o.value}
            variant={o.value === better ? "primary" : "secondary"}
            aria-pressed={o.value === better}
            onClick={() => set(`${table.id}.better`, o.value)}
          >
            {o.label}
          </ActionButton>
        ))}
      </div>
    </div>
  );
}

/** A cell that prints its own name, such as "Something else:". */
function isLabelled(cell: Exclude<Cell, string>) {
  return (cell.kind === "check" && !!cell.label) || (cell.kind === "text" && !!cell.lead);
}

/**
 * A real table on a wide screen. On a phone every row becomes its own block with
 * the column names repeated inside it, because eleven columns do not fit a thumb.
 * The explicit roles keep it a table to a screen reader in both layouts.
 */
function ScreenTable({ table, values, set }: { table: TableBlock; values: Values; set: SetValue }) {
  const total = table.widths.reduce((a, b) => a + b, 0);
  const tight = table.head.length > 6;
  // When the rows name themselves, a phone has nowhere to show the first heading.
  const first = table.rows[0][0];
  const named = typeof first === "string" ? !/^\d+$/.test(first) : isLabelled(first);

  return (
    <div>
      {table.asksBetter && <AskBetter table={table} values={values} set={set} />}
      {named && (
        <p aria-hidden="true" className="border-b pb-2 text-lg font-semibold leading-snug md:hidden" style={{ borderColor: "var(--field-line)" }}>
          {table.head[0]}
        </p>
      )}
      <table role="table" className="w-full table-fixed border-collapse text-left text-base max-md:block">
        <thead role="rowgroup" className="max-md:sr-only">
          <tr role="row">
            {table.head.map((h, c) => (
              <th
                key={c}
                role="columnheader"
                scope="col"
                className={`border-b py-2 align-bottom font-semibold leading-snug ${tight ? "px-1 text-sm" : "px-2"}`}
                style={{ width: `${(table.widths[c] / total) * 100}%`, borderColor: "var(--field-line)" }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-md:block">
          {table.rows.map((row, r) => {
            const name = rowLabel(table, r);
            return (
              <tr
                key={r}
                role="row"
                className="border-b max-md:grid max-md:grid-cols-6 max-md:items-end max-md:gap-x-3 max-md:gap-y-3 max-md:py-5"
                style={{ borderColor: "var(--line)" }}
              >
                {row.map((cell, c) => (
                  <td
                    key={c}
                    role="cell"
                    className={`min-w-0 align-top md:py-2 ${tight ? "md:px-1" : "md:px-2"} ${cell === "" ? "max-md:hidden" : ""}`}
                    style={{ gridColumn: `span ${table.phone?.[c] ?? 6}` }}
                  >
                    {typeof cell === "string" ? (
                      <PrintedCell text={cell} phoneText={c === 0 ? name : cell} head={c === 0 ? undefined : table.head[c]} />
                    ) : (
                      <>
                        {!isLabelled(cell) && (
                          <p aria-hidden="true" className="mb-1 font-semibold leading-snug md:hidden">
                            {table.head[c]}
                          </p>
                        )}
                        <ScreenCell
                          cell={cell}
                          table={table}
                          r={r}
                          c={c}
                          label={`${table.head[c]}, ${name}`}
                          values={values}
                          set={set}
                        />
                      </>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PrintedCell({ text, phoneText, head }: { text: string; phoneText: string; head?: string }) {
  if (head) {
    return (
      <div className="md:py-2">
        <p aria-hidden="true" className="text-sm text-muted md:hidden">
          {head}
        </p>
        {text}
      </div>
    );
  }
  return (
    <div className="font-semibold md:py-2">
      <span className="max-md:hidden">{text}</span>
      <span className="text-lg md:hidden">{phoneText}</span>
    </div>
  );
}

function ScreenCell({
  cell,
  table,
  r,
  c,
  label,
  values,
  set,
}: {
  cell: Exclude<Cell, string>;
  table: TableBlock;
  r: number;
  c: number;
  label: string;
  values: Values;
  set: SetValue;
}) {
  const id = `${table.id}.${r}.${c}`;
  const value = values[id] ?? "";

  switch (cell.kind) {
    case "text":
      return (
        <div className={cell.lead && cell.lead.length > 3 ? "" : "flex items-start gap-2"}>
          {cell.lead && <span className="font-semibold md:pt-2">{cell.lead}</span>}
          <Growing
            label={cell.lead ? `${cell.lead} ${label}` : label}
            rows={1}
            max={cell.short ? LIMITS.short : LIMITS.cell}
            value={value}
            onChange={(v) => set(id, v)}
          />
        </div>
      );
    case "check":
      return (
        <Tick
          label={cell.label}
          hiddenLabel={cell.label ? undefined : label}
          on={Boolean(value)}
          onChange={(on) => set(id, on ? "1" : "")}
        />
      );
    case "number":
      return cell.max ? (
        <Rating label={label} max={cell.max} value={value} onChange={(v) => set(id, v)} />
      ) : (
        <NumberBox label={label} value={value} onChange={(v) => set(id, v)} />
      );
    case "pair":
      return (
        <div className="flex gap-2">
          {cell.names.map((n, i) => (
            <div key={n} className="min-w-0 flex-1">
              <p aria-hidden="true" className="text-sm text-muted">
                {n}
              </p>
              <NumberBox
                label={`${n}, ${label}`}
                value={values[`${id}.${i}`] ?? ""}
                onChange={(v) => set(`${id}.${i}`, v)}
              />
            </div>
          ))}
        </div>
      );
    case "calc": {
      const results = calculate(table, r, c, values);
      return (
        <output aria-label={label} className="block font-bold tabular-nums md:py-2">
          {results.length === 0
            ? "–"
            : results.map((x) => (
                <span key={x.name ?? ""} className="block">
                  {x.name && <span className="text-sm font-normal text-muted">{x.name} </span>}
                  {x.value}
                </span>
              ))}
        </output>
      );
    }
  }
}

function NumberBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      maxLength={LIMITS.number}
      className={`${BOX} min-h-11 px-2`}
      style={BOX_LINE}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** One digit from 1 up to `max`. The newest digit wins, so a score is changed by typing over it. */
function Rating({
  label,
  max,
  value,
  onChange,
}: {
  label: string;
  max: number;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={`${label}, 1 to ${max}`}
      className={`${BOX} min-h-11 px-2 text-center font-semibold`}
      style={BOX_LINE}
      value={value}
      onChange={(e) => {
        const typed = e.target.value;
        if (typed === "") return onChange("");
        const digits = [...typed].filter((d) => d >= "1" && d <= String(max));
        const next = digits.filter((d) => d !== value).at(-1) ?? digits.at(-1);
        if (next) onChange(next);
      }}
    />
  );
}
