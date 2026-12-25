"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { book } from "@/content/book/book";
import { getTable, type Block, type Box, type Sheet, type TableBlock } from "@/content/book/worksheets";
import { calculate, countPasses } from "@/lib/book/maths";
import { photoKey } from "@/lib/book/sheetState";
import { useMounted } from "@/lib/book/sheetStore";
import "./print-sheet.css";

type Values = Record<string, string>;

const LARGEST_PT = 10.5;
const SMALLEST_PT = 5;

/** Steps the type size down until the whole sheet sits on its page. */
function fit(el: HTMLElement) {
  for (let pt = LARGEST_PT; pt >= SMALLEST_PT; pt -= 0.25) {
    el.style.fontSize = `${pt}pt`;
    if (el.scrollHeight <= el.clientHeight) return;
  }
}

/** The paper version. Give it no values and every box becomes a line to write on. */
export function PrintSheet({ sheet, values }: { sheet: Sheet; values: Values }) {
  const ref = useRef<HTMLDivElement>(null);
  const mounted = useMounted();

  useEffect(() => {
    if (!mounted) return;
    const onPrint = () => ref.current && fit(ref.current);
    /* Fires for the page's own buttons and for the browser's print command alike. */
    window.addEventListener("beforeprint", onPrint);
    return () => window.removeEventListener("beforeprint", onPrint);
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div ref={ref} className="print-sheet" aria-hidden="true">
      <style>{"@page { size: letter portrait; margin: 0.5in; }"}</style>
      <div className="ps-head">
        <strong>
          {sheet.letter}. {sheet.title}
        </strong>
        <span>{book.title}</span>
      </div>
      {sheet.blocks.map((b, i) => (
        <PaperBlock key={i} block={b} sheet={sheet} values={values} />
      ))}
      <div className="ps-foot">
        From {book.title} by {book.author}. Free worksheets, links and tools: vexkan.ca/guide
      </div>
    </div>,
    document.body
  );
}

function PaperBlock({ block: b, sheet, values }: { block: Block; sheet: Sheet; values: Values }) {
  switch (b.kind) {
    case "fields":
      return (
        <div className="ps-fields">
          {b.fields.map((f) => (
            <div key={f.id} className="ps-field">
              <span className="ps-label">{f.label}</span>
              <span className="ps-blank">{values[f.id]}</span>
            </div>
          ))}
        </div>
      );
    case "safety":
      return <div className="ps-safety">{b.text}</div>;
    case "tip":
      return (
        <div>
          <strong>Tip:</strong> {b.text}
        </div>
      );
    case "boxes":
      return (
        <div className="ps-boxes" style={{ flexGrow: b.lines }}>
          {b.boxes.map((box) => (
            <PaperBox key={box.id} box={box} lines={b.lines} sheet={sheet} values={values} />
          ))}
        </div>
      );
    case "checks":
      return (
        <div className="ps-checks">
          <span className="ps-label">{b.label}</span>
          {b.options.map((o, i) => (
            <CheckBox key={o} on={Boolean(values[`${b.id}.${i}`])} label={o} />
          ))}
        </div>
      );
    case "table":
      return <PaperTable table={b} values={values} />;
  }
}

function PaperBox({ box, lines, sheet, values }: { box: Box; lines: number; sheet: Sheet; values: Values }) {
  const photo = values[photoKey(box.id)];
  const table = box.count && getTable(sheet, box.count.table);
  const passes = box.count && table ? countPasses(table, box.count.column, values)?.passes : undefined;
  /* Blank lines are fine on screen, but on paper they push the rest off the page. */
  const answer = passes === undefined ? (values[box.id] ?? "").trim().replace(/\n\s*\n/g, "\n") : String(passes);

  return (
    <div className="ps-boxed">
      <div>
        <span className="ps-label">{box.label}</span>
        {box.hint && <span className="ps-hint"> {box.hint}</span>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- it comes from browser storage, not a server */}
      {photo && <img className="ps-photo" src={photo} alt="" />}
      {answer ? (
        <div className={box.count ? "ps-count" : "ps-answer"}>{answer}</div>
      ) : photo ? null : box.sketch || box.count ? (
        <div className={box.sketch ? "ps-draw" : undefined} />
      ) : (
        Array.from({ length: lines }, (_, i) => <div key={i} className="ps-line" />)
      )}
    </div>
  );
}

function PaperTable({ table, values }: { table: TableBlock; values: Values }) {
  const columns = { gridTemplateColumns: table.widths.map((w) => `minmax(0, ${w}fr)`).join(" ") };

  return (
    <div className="ps-table" data-tight={table.head.length > 6 || undefined} style={{ flexGrow: table.rows.length }}>
      <div className="ps-row" data-head="" style={columns}>
        {table.head.map((h, c) => (
          <div key={c} className="ps-cell">
            {h}
          </div>
        ))}
      </div>
      {table.rows.map((row, r) => (
        <div key={r} className="ps-row" style={columns}>
          {row.map((_, c) => (
            <div key={c} className="ps-cell">
              <PaperCell table={table} r={r} c={c} values={values} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function PaperCell({ table, r, c, values }: { table: TableBlock; r: number; c: number; values: Values }) {
  const cell = table.rows[r][c];
  if (typeof cell === "string") return cell;
  const id = `${table.id}.${r}.${c}`;
  const value = values[id] ?? "";

  switch (cell.kind) {
    case "text":
      return [cell.lead, value].filter(Boolean).join(" ");
    case "check":
      return <CheckBox on={Boolean(value)} label={cell.label} />;
    case "number":
      return value;
    case "pair":
      return <Named parts={cell.names.map((name, i) => ({ name, value: values[`${id}.${i}`] ?? "" }))} />;
    case "calc":
      return <Named parts={calculate(table, r, c, values)} />;
  }
}

/** "Time 42s  Score 18", leaving out whatever was not filled in. */
function Named({ parts }: { parts: { name?: string; value: string }[] }) {
  return (
    <span className="ps-named">
      {parts.map(
        (p) =>
          p.value && (
            <span key={p.name ?? ""}>
              {p.name && <span className="ps-hint">{p.name} </span>}
              {p.value}
            </span>
          )
      )}
    </span>
  );
}

function CheckBox({ on, label }: { on: boolean; label?: string }) {
  return (
    <span className="ps-check">
      <span className="ps-box">{on ? "✓" : ""}</span>
      {label}
    </span>
  );
}
