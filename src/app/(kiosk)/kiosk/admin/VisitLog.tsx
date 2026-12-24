"use client";

import { useMemo, useState } from "react";
import {
  alphabetical,
  formatDuration,
  formatHours,
  isForgotten,
  sessionMs,
  visitsByDay,
  type VisitDay,
} from "@/lib/kiosk/hours";
import { CLUB_TIMEZONE } from "@/lib/kiosk/schedule";
import type { KioskState, Session } from "@/lib/kiosk/types";

/** Days shown before "Show older", and added by each tap of it. */
const DAYS_AT_ONCE = 30;

const DAY_LABEL = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLUB_TIMEZONE,
  weekday: "short",
  year: "numeric",
  month: "short",
  day: "numeric",
});
const TIME = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLUB_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Every visit on record, for the whole club or one member.
 *
 * A picker rather than a search box: one member's full name can be the start of
 * another's, and typing it would match both.
 */
export function VisitLog({
  state,
  now,
  memberId,
  onMemberChange,
}: {
  state: KioskState;
  now: number;
  /** Empty for everyone. */
  memberId: string;
  onMemberChange: (memberId: string) => void;
}) {
  const everyone = useMemo(
    () => alphabetical(state.members, state.sessions, now),
    [state.members, state.sessions, now],
  );
  const days = useMemo(
    () => visitsByDay(state.sessions, memberId || undefined),
    [state.sessions, memberId],
  );
  const names = new Map(state.members.map((m) => [m.id, `${m.firstName} ${m.lastName}`]));

  const visits = days.flatMap((d) => d.visits);
  const totalMs = visits.reduce((sum, v) => sum + sessionMs(v, now), 0);

  return (
    <section>
      <h2 className="mb-2 font-serif text-xl font-semibold">Visits</h2>
      <select
        value={memberId}
        onChange={(e) => onMemberChange(e.target.value)}
        aria-label="Whose visits to show"
        className="mb-2 min-h-[48px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-4 font-serif text-base"
      >
        <option value="">Everyone ({state.sessions.length})</option>
        {everyone.map(({ member, visits: count }) => (
          <option key={member.id} value={member.id}>
            {member.firstName} {member.lastName} ({count}){member.active ? "" : " · inactive"}
          </option>
        ))}
      </select>

      {visits.length === 0 ? (
        <p className="font-mono text-sm text-k-sketch">No visits recorded yet.</p>
      ) : (
        <>
          <p className="mb-4 font-mono text-[11px] text-k-sketch">
            {plural(visits.length, "visit")} · {plural(days.length, "day")} · {formatHours(totalMs)}h
          </p>
          {/* Keyed, so choosing somebody else starts again from their newest. */}
          <Days key={memberId} days={days} names={memberId ? null : names} now={now} />
        </>
      )}
    </section>
  );
}

function Days({
  days,
  names,
  now,
}: {
  days: VisitDay[];
  /** Null when every row is the same person. */
  names: Map<string, string> | null;
  now: number;
}) {
  const [shown, setShown] = useState(DAYS_AT_ONCE);

  return (
    <>
      <ol className="flex flex-col gap-4">
        {days.slice(0, shown).map(({ day, visits }) => (
          <li key={day}>
            <h3 className="mb-1 flex items-baseline justify-between gap-3 font-serif font-semibold">
              {DAY_LABEL.format(Date.parse(visits[0].signedInAt))}
              {names && (
                <span className="font-mono text-[11px] font-normal text-k-sketch">
                  {plural(visits.length, "visit")}
                </span>
              )}
            </h3>
            <ul className="flex flex-col divide-y divide-k-rule rounded-xl border-2 border-k-rule bg-k-card">
              {visits.map((visit) => (
                <VisitRow
                  key={visit.id}
                  visit={visit}
                  name={names && (names.get(visit.memberId) ?? "Unknown member")}
                  now={now}
                />
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {days.length > shown && (
        <button
          onClick={() => setShown(shown + DAYS_AT_ONCE)}
          className="mt-4 min-h-[52px] w-full rounded-xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
        >
          Show older · {plural(days.length - shown, "day")} left
        </button>
      )}
    </>
  );
}

function VisitRow({ visit, name, now }: { visit: Session; name: string | null; now: number }) {
  const forgotten = isForgotten(visit, now);
  const open = visit.signedOutAt === null && !forgotten;
  const from = TIME.format(Date.parse(visit.signedInAt));
  /*
   * A sign-out days later is the next time they came, not when they left, so a
   * forgotten one says so instead of printing a time that never happened.
   */
  const to =
    forgotten || visit.signedOutAt === null
      ? "no sign-out"
      : TIME.format(Date.parse(visit.signedOutAt));

  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2">
      {name && <span className="w-full truncate font-serif sm:w-auto sm:flex-1">{name}</span>}
      <span className={`font-mono text-[11px] tabular-nums ${name ? "flex-1 sm:w-48 sm:flex-none" : "flex-1"}`}>
        {open ? from : `${from} – ${to}`}
      </span>
      <span
        className={`font-mono text-[11px] tabular-nums sm:w-28 sm:text-right ${
          open ? "text-k-grass-ink" : "text-k-sketch"
        }`}
      >
        {open ? "here now" : formatDuration(sessionMs(visit, now))}
        {(visit.autoClosed || forgotten) && <span className="text-k-bolt-ink"> ·est</span>}
      </span>
    </li>
  );
}
