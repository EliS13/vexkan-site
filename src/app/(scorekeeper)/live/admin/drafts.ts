"use client";

import { useSyncExternalStore } from "react";
import type { Bags } from "@/lib/live/scoring";

/**
 * Numbers entered but not yet saved, kept per match on this phone.
 *
 * They outlive a failed save, a switch to another match, an expired passcode
 * and a page reload, which phones do on their own when short of memory.
 */
export type SideDraft = { mode: "bags" | "total"; bags: Bags; total: string };
export type Draft = { red: SideDraft; blue: SideDraft };
export type Drafts = Record<number, Draft>;

const KEY = "vexkan-live-drafts-v1";
const NONE: Drafts = {};
const listeners = new Set<() => void>();
let drafts: Drafts | null = null;

function read(): Drafts {
  if (drafts === null) {
    try {
      drafts = (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Drafts) ?? {};
    } catch {
      drafts = {};
    }
  }
  return drafts;
}

export function setDraft(match: number, draft: Draft | null) {
  const next = { ...read() };
  if (draft) next[match] = draft;
  else delete next[match];
  drafts = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing. The copy in memory still works until the page closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDrafts(): Drafts {
  return useSyncExternalStore(subscribe, read, () => NONE);
}
