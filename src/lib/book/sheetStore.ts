"use client";

import { useCallback, useSyncExternalStore } from "react";
import { EMPTY, parseState, withDone, withValue, type SheetState } from "./sheetState";

/**
 * Where worksheet answers live: this browser, and nowhere else.
 *
 * Deliberately not built on `createLocalStore`. That store copies every write to
 * Supabase as soon as accounts are switched on, and the book promises readers
 * that worksheet answers are never sent to a server.
 *
 * Answers are also held in memory, so typing still works when the browser
 * refuses to save (private windows, a full disk, blocked storage). The page
 * then says it is not saving instead of quietly losing work.
 */
const PREFIX = "btc-worksheet-v2:";

const cache = new Map<string, SheetState>();
const listeners = new Set<() => void>();
let unsaved = false;

const notify = () => listeners.forEach((l) => l());

function read(slug: string): SheetState {
  const held = cache.get(slug);
  if (held) return held;
  let state = EMPTY;
  try {
    state = parseState(localStorage.getItem(PREFIX + slug));
  } catch {
    unsaved = true;
  }
  cache.set(slug, state);
  return state;
}

export function writeSheet(slug: string, state: SheetState) {
  cache.set(slug, state);
  try {
    if (state === EMPTY) localStorage.removeItem(PREFIX + slug);
    else localStorage.setItem(PREFIX + slug, JSON.stringify(state));
    unsaved = false;
  } catch {
    unsaved = true;
  }
  notify();
}

/**
 * Drops what is in memory so the next read comes from storage. Skipped while
 * saving is failing, because then memory holds the only copy.
 */
function reload() {
  if (unsaved) return;
  cache.clear();
  notify();
}

function onStorage(e: StorageEvent) {
  if (!e.key || e.key.startsWith(PREFIX)) reload();
}

/* A tab that was asleep misses storage events, so it looks again on waking. */
function onVisible() {
  if (document.visibilityState === "visible") reload();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onVisible);
    document.addEventListener("visibilitychange", onVisible);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onVisible);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const now = () => new Date().toISOString();

export function useSheet(slug: string) {
  const state = useSyncExternalStore(
    subscribe,
    () => read(slug),
    () => EMPTY
  );
  const set = useCallback(
    (key: string, value: string) => writeSheet(slug, withValue(read(slug), key, value, now())),
    [slug]
  );
  const setDone = useCallback(
    (done: boolean) => writeSheet(slug, withDone(read(slug), done, now())),
    [slug]
  );
  const clear = useCallback(() => writeSheet(slug, EMPTY), [slug]);
  return { state, set, setDone, clear };
}

/** True while this browser is refusing to save. */
export function useUnsaved(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => unsaved,
    () => false
  );
}

export function readSheets(slugs: string[]): Record<string, SheetState> {
  return Object.fromEntries(slugs.map((s) => [s, read(s)]));
}

/** False on the server and during hydration, true once the page is live. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}
