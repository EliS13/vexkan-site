import type { Sheet } from "@/content/book/worksheets";

/** What one worksheet remembers. Plain data, so it can be saved, tested and backed up. */
export interface SheetState {
  /** Answers by box. An empty box has no entry, so "nothing typed" is simply {}. */
  values: Record<string, string>;
  done: boolean;
  /** When it last changed, as an ISO date. Empty for an untouched sheet. */
  at: string;
}

export const EMPTY: SheetState = { values: {}, done: false, at: "" };

/**
 * The most each kind of box holds. Set so a completely full sheet still prints
 * on one page at a size people can read.
 */
export const LIMITS = { field: 40, cell: 90, short: 30, box: 320, number: 10 } as const;

const LONGEST = Math.max(...Object.values(LIMITS));

/** Photos sit beside their box's words. Small enough that a full sheet fits in browser storage. */
export const PHOTO_LIMIT = 300_000;
export const photoKey = (boxId: string) => `${boxId}.photo`;

/** Only pictures this site made. A backup file can come from anywhere. */
function isPhoto(value: string): boolean {
  return value.length <= PHOTO_LIMIT && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);
}

export function withValue(state: SheetState, key: string, value: string, now: string): SheetState {
  const values = { ...state.values };
  if (value === "") delete values[key];
  else values[key] = value;
  return { ...state, values, at: now };
}

export function withDone(state: SheetState, done: boolean, now: string): SheetState {
  return { ...state, done, at: now };
}

export type Progress = "new" | "started" | "done";

export function sheetProgress(state: SheetState): Progress {
  if (state.done) return "done";
  return Object.keys(state.values).length > 0 ? "started" : "new";
}

/** Reads anything into a usable sheet. Saved data is never trusted to be whole. */
export function toState(raw: unknown): SheetState {
  if (!raw || typeof raw !== "object") return EMPTY;
  const { values, done, at } = raw as Record<string, unknown>;
  const clean: Record<string, string> = {};
  if (values && typeof values === "object" && !Array.isArray(values)) {
    for (const [k, v] of Object.entries(values)) {
      if (k === "__proto__" || typeof v !== "string" || v === "") continue;
      if (!k.endsWith(".photo")) clean[k] = v.slice(0, LONGEST);
      else if (isPhoto(v)) clean[k] = v;
    }
  }
  return { values: clean, done: done === true, at: typeof at === "string" ? at : "" };
}

export function parseState(raw: string | null): SheetState {
  if (!raw) return EMPTY;
  try {
    return toState(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

/** Every box on a sheet, by the key its answer is saved under. Worked-out cells have none. */
export function fieldKeys(sheet: Sheet): string[] {
  const keys: string[] = [];
  for (const b of sheet.blocks) {
    if (b.kind === "fields") keys.push(...b.fields.map((f) => f.id));
    if (b.kind === "checks") keys.push(...b.options.map((_, i) => `${b.id}.${i}`));
    if (b.kind === "boxes") {
      for (const box of b.boxes) {
        if (!box.count) keys.push(box.id);
        if (box.sketch) keys.push(photoKey(box.id));
      }
    }
    if (b.kind !== "table") continue;

    b.rows.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (typeof cell === "string" || cell.kind === "calc") return;
        const key = `${b.id}.${r}.${c}`;
        if (cell.kind === "pair") keys.push(...cell.names.map((_, i) => `${key}.${i}`));
        else keys.push(key);
      })
    );
    if (b.asksBetter) keys.push(`${b.id}.better`);
  }
  return keys;
}
