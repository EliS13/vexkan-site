import type { TableBlock } from "@/content/book/worksheets";

type Values = Record<string, string>;

/** "12", "12.5s", "12,5" and "1:05" are all things people write in a try box. */
function parseTry(raw: string): { value: number; clock: boolean } | null {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/\s*(s|secs?|seconds?)$/, "")
    .replace(",", ".");
  const clock = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(s);
  if (clock) return { value: Number(clock[1]) * 60 + Number(clock[2]), clock: true };
  return /^\d+(\.\d+)?$/.test(s) ? { value: Number(s), clock: false } : null;
}

function show(value: number, clock: boolean): string {
  /* The nudge keeps halves such as 59.85 from rounding down on a stray binary digit. */
  const tenths = Math.round(value * 10 + 1e-6) / 10;
  if (!clock) return String(tenths);
  const minutes = Math.floor(tenths / 60);
  const seconds = Math.round((tenths - minutes * 60) * 10) / 10;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export type Better = "more" | "less";

/** Clock times such as 1:05 mean less is better. Anything else is taken as a count. */
export function guessBetter(raw: string[]): Better {
  return raw.some((r) => parseTry(r)?.clock) ? "less" : "more";
}

/**
 * The average and worst of some numbers. Words such as "jam" are left out.
 *
 * The worst try is the lowest number when counting points, and the highest when
 * counting seconds or misses, so the sheet asks which it is.
 */
export function summarize(raw: string[], better: Better = guessBetter(raw)) {
  const tries = raw.map(parseTry).filter((t) => t !== null);
  if (tries.length === 0) return null;

  const clock = tries.some((t) => t.clock);
  const values = tries.map((t) => t.value);
  return {
    average: show(values.reduce((a, b) => a + b, 0) / values.length, clock),
    worst: show(better === "less" ? Math.max(...values) : Math.min(...values), clock),
  };
}

/** Which way is better in a table of tries: what someone chose, or a guess from what they typed. */
export function betterFor(table: TableBlock, values: Values): Better {
  const chosen = values[`${table.id}.better`];
  if (chosen === "more" || chosen === "less") return chosen;
  return guessBetter(
    table.rows.flatMap((row, r) =>
      row.flatMap((cell, c) =>
        typeof cell !== "string" && cell.kind === "number" ? [values[`${table.id}.${r}.${c}`] ?? ""] : []
      )
    )
  );
}

/** Ticks in one column. Null until something is written, so an unused sheet doesn't claim zero passes. */
export function countPasses(table: TableBlock, column: number, values: Values) {
  const outOf = table.rows.filter((row) => {
    const cell = row[column];
    return typeof cell !== "string" && cell.kind === "check";
  }).length;
  const used = Object.keys(values).some((k) => k.startsWith(`${table.id}.`));
  const passes = table.rows.filter((_, r) => values[`${table.id}.${r}.${column}`]).length;
  return used ? { passes, outOf } : null;
}

export interface Result {
  /** Set when a cell holds more than one answer, such as "Time" and "Score". */
  name?: string;
  value: string;
}

/** What belongs in a worked-out cell. Empty until there is something to work out. */
export function calculate(table: TableBlock, r: number, c: number, values: Values): Result[] {
  const cell = table.rows[r][c];
  if (typeof cell === "string" || cell.kind !== "calc") return [];
  const at = (row: number, column: number) => values[`${table.id}.${row}.${column}`] ?? "";

  switch (cell.op) {
    case "average":
    case "worst": {
      const sum = summarize(cell.columns.map((column) => at(r, column)), betterFor(table, values));
      return sum ? [{ value: sum[cell.op] }] : [];
    }
    case "columnAverage": {
      const above = table.rows[0][c];
      if (typeof above === "string" || above.kind !== "pair") return [];
      return above.names.flatMap((name, i) => {
        const sum = summarize(table.rows.map((_, row) => values[`${table.id}.${row}.${c}.${i}`] ?? ""));
        return sum ? [{ name, value: sum.average }] : [];
      });
    }
    case "columnPasses": {
      const count = countPasses(table, c, values);
      return count ? [{ value: `${count.passes} / ${count.outOf}` }] : [];
    }
    case "columnTotal": {
      const scores = table.rows.map((_, row) => at(row, c)).filter((v) => /^\d+$/.test(v));
      return scores.length ? [{ value: String(scores.reduce((sum, v) => sum + Number(v), 0)) }] : [];
    }
  }
}
