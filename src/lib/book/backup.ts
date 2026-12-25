import { getSheet } from "@/content/book/worksheets";
import { fieldKeys, sheetProgress, toState, type SheetState } from "./sheetState";

/**
 * The backup file: how worksheets move to another device without an account.
 * It is made and read entirely in the browser.
 */
const APP = "built-to-compete";

export function makeBackup(sheets: Record<string, SheetState>, now: string): string {
  const used = Object.entries(sheets).filter(([, s]) => sheetProgress(s) !== "new");
  return JSON.stringify({ app: APP, savedAt: now, sheets: Object.fromEntries(used) }, null, 2);
}

export type BackupResult =
  | { ok: true; sheets: Record<string, SheetState> }
  | { ok: false; reason: string };

export function readBackup(text: string): BackupResult {
  const notOurs = { ok: false, reason: "That file isn’t a worksheet backup from this site." } as const;
  let file: { app?: unknown; sheets?: unknown };
  try {
    file = JSON.parse(text);
  } catch {
    return notOurs;
  }
  if (!file || file.app !== APP || !file.sheets || typeof file.sheets !== "object") return notOurs;

  const sheets: Record<string, SheetState> = {};
  for (const [slug, raw] of Object.entries(file.sheets)) {
    const sheet = getSheet(slug);
    if (!sheet) continue;
    const state = toState(raw);
    const known = new Set(fieldKeys(sheet));
    const values = Object.fromEntries(Object.entries(state.values).filter(([k]) => known.has(k)));
    const clean = { ...state, values };
    if (sheetProgress(clean) !== "new") sheets[slug] = clean;
  }
  return Object.keys(sheets).length > 0
    ? { ok: true, sheets }
    : { ok: false, reason: "That backup has no filled-in worksheets in it." };
}
