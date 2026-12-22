import { programFamily, type LiveEvent } from "./vexEvents";

/** The filters above the competitions. Dates are "2027-02-13", or empty for any. */
export type EventFilter = { family: "all" | "iq" | "v5"; from: string; to: string };

export const NO_FILTER: EventFilter = { family: "all", from: "", to: "" };

export function isFiltering(f: EventFilter): boolean {
  return f.family !== "all" || f.from !== "" || f.to !== "";
}

/** The day as the event cards print it, so a filter never disagrees with a card. */
function day(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

/**
 * An event matches when any of its days falls in the range, so a tournament on
 * the 12th to 14th is still there from the 13th. One with no date yet cannot be
 * placed in a range, so it shows only when no dates are chosen.
 */
export function filterEvents(events: LiveEvent[], f: EventFilter): LiveEvent[] {
  // Entered the wrong way round, it is still obvious which days were meant.
  const [from, to] = f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from, f.to];

  return events.filter((e) => {
    if (f.family !== "all" && programFamily(e.program) !== f.family) return false;
    if (!from && !to) return true;
    const starts = day(e.startsAt);
    if (!starts) return false;
    const ends = day(e.endsAt) || starts;
    return (!from || ends >= from) && (!to || starts <= to);
  });
}
