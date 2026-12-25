"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseChat, type Turn } from "./chat";

/**
 * The chat with the AI coach, kept in this tab only.
 *
 * Session storage, not local storage: following a link to a worksheet and coming
 * back keeps the chat, but closing the tab ends it, so the next person on a
 * shared school computer doesn't find it.
 */
const KEY = "btc-coach-chat";
const listeners = new Set<() => void>();
/* Also held here, for browsers that refuse to store anything. */
let held: string | null = null;

function read(): string {
  if (held === null) {
    try {
      held = sessionStorage.getItem(KEY) ?? "";
    } catch {
      held = "";
    }
  }
  return held;
}

export function writeChat(turns: Turn[]) {
  held = turns.length ? JSON.stringify(turns) : "";
  try {
    if (held) sessionStorage.setItem(KEY, held);
    else sessionStorage.removeItem(KEY);
  } catch {
    // The chat still works, it just won't survive a refresh.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function parse(raw: string): Turn[] {
  if (!raw) return [];
  try {
    const saved: unknown = JSON.parse(raw);
    /* A finished chat ends with an answer, and the check wants one that ends with a question. */
    if (!Array.isArray(saved) || !parseChat(saved.slice(0, -1))) return [];
    return saved as Turn[];
  } catch {
    return [];
  }
}

export function useChat(): Turn[] {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => parse(raw), [raw]);
}
