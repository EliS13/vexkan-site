import { CLUB_TIMEZONE } from "./schedule";
import type { Member, Session } from "./types";

/**
 * Every question the kiosk and the leaderboard ask about time, answered from
 * the session rows alone. Pure functions with `now` passed in rather than read
 * from the clock, so the arithmetic is testable and the same call gives the
 * same answer on the server and in the browser.
 */

/**
 * A visit longer than this was a forgotten sign-out, not a long day.
 *
 * Chosen from the record: real visits top out at a little over eleven hours
 * (a full Saturday into the evening), and forgotten ones start at nearly
 * twenty-three, because the next sign-out is the following day or later.
 * Nothing at all fell between the two, so sixteen hours sits in the gap with
 * room either side — a genuinely long competition day still counts in full.
 */
export const FORGOTTEN_AFTER_MS = 16 * 60 * 60 * 1000;

/**
 * What a forgotten sign-out is credited with instead. A typical club visit,
 * rather than nothing: they did come, they just never tapped out.
 */
export const FORGOTTEN_CREDIT_MS = 2 * 60 * 60 * 1000;

/**
 * Members whose forgotten sign-outs count for three hours instead of two:
 * Eli Seeliger (two roster records), Evia Seeliger and Zhizhi Gao, who stay
 * for longer sessions than most.
 */
export const LONG_STAY_MEMBER_IDS: ReadonlySet<string> = new Set([
  "1b104059-1787-461d-a83e-0f0c1c623d5b", // Eli Seeliger
  "a95bc7bc-edee-42fe-b3ed-cdd99b3df279", // Eli Seeliger
  "d9e0d3e3-2c60-4144-a0e5-0abc0e76a541", // Evia Seeliger
  "2c000526-e873-4757-bebe-972a9daaec9b", // Zhizhi Gao
]);
export const LONG_STAY_CREDIT_MS = 3 * 60 * 60 * 1000;

/** What one member's forgotten sign-out is credited with. */
export function forgottenCreditMs(memberId: string): number {
  return LONG_STAY_MEMBER_IDS.has(memberId) ? LONG_STAY_CREDIT_MS : FORGOTTEN_CREDIT_MS;
}

/** Wall-clock length of a session as recorded, before any rule applies. */
function recordedMs(session: Session, now: number): number {
  const start = Date.parse(session.signedInAt);
  const end = session.signedOutAt === null ? now : Date.parse(session.signedOutAt);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, end - start);
}

/**
 * Whether a session ran past the forgotten-sign-out limit — closed that late,
 * or still open that long after it started.
 */
export function isForgotten(session: Session, now: number): boolean {
  return recordedMs(session, now) > FORGOTTEN_AFTER_MS;
}

/**
 * The one open session for a member, if they are in the room.
 *
 * A session left open past the forgotten limit does not count: nobody has
 * been in the room for sixteen hours, so their tile shows them out and their
 * next sign-in starts a fresh visit rather than closing a four-day one.
 */
export function openSessionFor(
  sessions: Session[],
  memberId: string,
  now: number,
): Session | undefined {
  return sessions.find(
    (s) => s.memberId === memberId && s.signedOutAt === null && !isForgotten(s, now),
  );
}

export function isSignedIn(sessions: Session[], memberId: string, now: number): boolean {
  return openSessionFor(sessions, memberId, now) !== undefined;
}

/**
 * How long one session counts for. An open session is measured to `now`.
 *
 * Clamped at zero: a session can read as negative when an iPad's clock is
 * behind the server's, and a negative slice would quietly eat real hours out of
 * a member's total rather than showing up as an obvious error.
 *
 * A forgotten sign-out counts as forgottenCreditMs rather than the days it
 * was left open. Applied here, where every total, ranking and badge reads its
 * hours from, so the rows themselves are never rewritten and the limit can be
 * changed later without touching the record.
 */
export function sessionMs(session: Session, now: number): number {
  const ms = recordedMs(session, now);
  return ms > FORGOTTEN_AFTER_MS ? forgottenCreditMs(session.memberId) : ms;
}

/**
 * When a session counts as having ended, as a timestamp. The real sign-out
 * for an ordinary visit; for a forgotten one, the credited length after it
 * started — so a visit left open over a weekend never reads as an all-nighter.
 */
export function sessionEnd(session: Session, now: number): number {
  return Date.parse(session.signedInAt) + sessionMs(session, now);
}

/*
 * People whose attendance means somebody else was in the room too.
 *
 * Eli was team leader for Michael Li and Michael Lian, so he was in the room
 * for all of their sessions whether or not he signed in himself. This is
 * written down rather than inferred: nothing in the session rows says who was
 * leading, and the kiosk never asked.
 *
 * It understates rather than overstates. Building alone, management and course
 * prep were never signed in for at all, so this counts only the time another
 * member's own record can vouch for.
 *
 * Deliberately kept out of totalMsFor, the leaderboard, badges and every club
 * figure. It is reported on a profile as its own line, so the ranked number
 * stays exactly the sum of that member's own sessions and can still be
 * reconciled against the record.
 */
export const ALONGSIDE: Record<string, string[]> = {
  "Eli Seeliger": ["Michael Li", "Michael Lian"],
};

/**
 * Time a member was in the room for somebody else's session but not their own.
 *
 * Overlapping sessions are merged and the member's own time is removed, so an
 * hour with both Michaels present counts once, and an hour they were signed in
 * for themselves is not counted twice.
 */
export function alongsideMs(
  member: Member,
  members: Member[],
  sessions: Session[],
  now: number,
): number {
  const names = ALONGSIDE[`${member.firstName} ${member.lastName}`];
  if (!names) return 0;

  const theirIds = new Set(
    members.filter((m) => names.includes(`${m.firstName} ${m.lastName}`)).map((m) => m.id),
  );
  if (theirIds.size === 0) return 0;

  const span = (s: Session): [number, number] => [Date.parse(s.signedInAt), sessionEnd(s, now)];

  const theirs = sessions
    .filter((s) => theirIds.has(s.memberId))
    .map(span)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  if (theirs.length === 0) return 0;

  // Merge overlaps so a night with both Michaels counts once.
  const merged: [number, number][] = [theirs[0]];
  for (const [start, end] of theirs.slice(1)) {
    const last = merged[merged.length - 1];
    if (start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  const mine = sessions
    .filter((s) => s.memberId === member.id)
    .map(span)
    .filter(([a, b]) => b > a);

  // Subtract anything already counted as their own attendance.
  let total = 0;
  for (const [start, end] of merged) {
    let uncovered = end - start;
    for (const [a, b] of mine) {
      const overlap = Math.min(end, b) - Math.max(start, a);
      if (overlap > 0) uncovered -= overlap;
    }
    total += Math.max(0, uncovered);
  }
  return total;
}

/** Total time in the room across every session, including the open one. */
export function totalMsFor(sessions: Session[], memberId: string, now: number): number {
  return sessions
    .filter((s) => s.memberId === memberId)
    .reduce((sum, s) => sum + sessionMs(s, now), 0);
}

export type MemberStanding = {
  member: Member;
  totalMs: number;
  /** Elapsed time in the current visit, or null when they are not in. */
  currentMs: number | null;
  visits: number;
  signedIn: boolean;
};

export function standingFor(
  member: Member,
  sessions: Session[],
  now: number,
): MemberStanding {
  const open = openSessionFor(sessions, member.id, now);
  return {
    member,
    totalMs: totalMsFor(sessions, member.id, now),
    currentMs: open ? sessionMs(open, now) : null,
    visits: sessions.filter((s) => s.memberId === member.id).length,
    signedIn: open !== undefined,
  };
}

/**
 * Sessions bucketed by member, built once per pass.
 *
 * standingFor walks the whole session list three times for every member, so a
 * roster of 24 with a season of 2,000 sessions did ~144,000 comparisons on each
 * render — and the clock re-renders every ten seconds. Bucketing first makes it
 * one pass over the sessions plus one pass over each member's own.
 *
 * Every function below returns exactly what the per-member version did; the
 * tests are unchanged and still pass.
 */
function bucketByMember(sessions: Session[]): Map<string, Session[]> {
  const byMember = new Map<string, Session[]>();
  for (const session of sessions) {
    const bucket = byMember.get(session.memberId);
    if (bucket) bucket.push(session);
    else byMember.set(session.memberId, [session]);
  }
  return byMember;
}

function standingFrom(member: Member, mine: Session[], now: number): MemberStanding {
  let totalMs = 0;
  let open: Session | undefined;
  for (const session of mine) {
    totalMs += sessionMs(session, now);
    if (session.signedOutAt === null && !isForgotten(session, now)) open = session;
  }
  return {
    member,
    totalMs,
    currentMs: open ? sessionMs(open, now) : null,
    visits: mine.length,
    signedIn: open !== undefined,
  };
}

const EMPTY: Session[] = [];

/**
 * By first name, not surname. Tiles read "Ben C.", so a member hunting for
 * their own tile is scanning first names; ordering by surname would send them
 * looking in the wrong place.
 */
const byName = (a: MemberStanding, b: MemberStanding) =>
  `${a.member.firstName} ${a.member.lastName}`.localeCompare(
    `${b.member.firstName} ${b.member.lastName}`,
  );

/**
 * Kiosk order: everyone signed in first, then alphabetical. This is what makes
 * "who is still here" readable without scrolling or counting.
 */
export function rosterOrder(
  members: Member[],
  sessions: Session[],
  now: number,
): MemberStanding[] {
  const byMember = bucketByMember(sessions);
  return members
    .filter((m) => m.active)
    .map((m) => standingFrom(m, byMember.get(m.id) ?? EMPTY, now))
    .sort((a, b) => {
      if (a.signedIn !== b.signedIn) return a.signedIn ? -1 : 1;
      return byName(a, b);
    });
}

/** Leaderboard order: most hours first, ties broken alphabetically so it is stable. */
export function leaderboard(
  members: Member[],
  sessions: Session[],
  now: number,
): MemberStanding[] {
  const byMember = bucketByMember(sessions);
  return members
    .filter((m) => m.active)
    .map((m) => standingFrom(m, byMember.get(m.id) ?? EMPTY, now))
    .sort((a, b) => b.totalMs - a.totalMs || byName(a, b));
}

/*
 * The club's year runs May 1st to April 30th, and rolls over on its own.
 *
 * All-time hours stopped being a live ranking once three years of paper went
 * in: the order barely moves, and somebody who joined in June reads their name
 * at the bottom of a list they cannot climb. Season hours reset with the club's
 * own year, so a member who keeps showing up rises.
 */
const SEASON_START_MONTH = 5; // May, 1-indexed as Intl reports it.

/** Club-local calendar date for an instant, as { year, month, day }. */
function clubDate(now: number, timeZone: string = CLUB_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now));
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return { year: value("year"), month: value("month"), day: value("day") };
}

/**
 * The instant the current season began, as an ISO string to compare against
 * `signedInAt` directly. String comparison rather than parsing every row: the
 * timestamps are ISO and sort lexicographically, and this runs over thousands
 * of sessions on every kiosk render.
 */
export function seasonStart(now: number, timeZone: string = CLUB_TIMEZONE): string {
  const { year, month } = clubDate(now, timeZone);
  const startYear = month >= SEASON_START_MONTH ? year : year - 1;
  return `${startYear}-05-01`;
}

/** Only the sessions that began in the season containing `now`. */
export function seasonSessions(sessions: Session[], now: number): Session[] {
  const start = seasonStart(now);
  return sessions.filter((s) => s.signedInAt >= start);
}

/**
 * The board shown when somebody signs out: this season only, whole active
 * roster. Members who have not come yet sit at the bottom on zero rather than
 * being hidden, so the list is the club rather than a subset of it.
 */
export function seasonLeaderboard(
  members: Member[],
  sessions: Session[],
  now: number,
): MemberStanding[] {
  return leaderboard(members, seasonSessions(sessions, now), now);
}

/**
 * Where a member stands, 1-indexed, with ties sharing a place. Two members on
 * 12 hours are both 3rd and the next is 5th — the ordinary way a scoreboard
 * reads, and the alternative would tell one of them they beat somebody they
 * did not.
 */
export function placeOf(standings: MemberStanding[], memberId: string): number | null {
  const index = standings.findIndex((s) => s.member.id === memberId);
  if (index === -1) return null;
  const mine = standings[index].totalMs;
  return standings.findIndex((s) => s.totalMs === mine) + 1;
}

/**
 * A member's most recent visits, newest first, for the roster's expanded row.
 * Open sessions are included: "here now" is the most recent visit there is.
 */
export function recentVisits(sessions: Session[], memberId: string, limit = 5): Session[] {
  return sessions
    .filter((s) => s.memberId === memberId)
    .sort((a, b) => b.signedInAt.localeCompare(a.signedInAt))
    .slice(0, limit);
}

export type VisitDay = {
  /** Club-local date, "2026-12-22". */
  day: string;
  visits: Session[];
};

/** Built once: a new formatter per row is what makes a long list slow. */
const CLUB_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLUB_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Every visit on record, newest first, under the club's date for it. Pass a
 * member to see only theirs.
 */
export function visitsByDay(sessions: Session[], memberId?: string): VisitDay[] {
  const days = new Map<string, Session[]>();
  const newestFirst = sessions
    .filter((s) => memberId === undefined || s.memberId === memberId)
    .sort((a, b) => b.signedInAt.localeCompare(a.signedInAt));
  for (const visit of newestFirst) {
    const day = CLUB_DAY.format(Date.parse(visit.signedInAt));
    const visits = days.get(day);
    if (visits) visits.push(visit);
    else days.set(day, [visit]);
  }
  return [...days].map(([day, visits]) => ({ day, visits }));
}

export function countSignedIn(members: Member[], sessions: Session[], now: number): number {
  // One pass over the open sessions instead of a scan per member.
  const open = new Set<string>();
  for (const s of sessions) if (s.signedOutAt === null && !isForgotten(s, now)) open.add(s.memberId);
  return members.filter((m) => m.active && open.has(m.id)).length;
}

/**
 * Durations read at arm's length, so hours and minutes only — no seconds
 * ticking on a wall display, and no "0h" prefix to decode.
 */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  // A quantity, not a time. This reads a season total, an average visit and a
  // visit that happened in November — "just now" was true of none of them.
  if (totalMinutes < 1) return "under a minute";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * How long someone has been in the room, for the tile they just tapped.
 *
 * The one place "just now" is honest: it describes a sign-in that happened
 * seconds ago, on a tile that says "here" in front of it. Everywhere else the
 * number is a quantity and belongs to formatDuration.
 */
export function formatElapsed(ms: number): string {
  return ms < 60_000 ? "just now" : formatDuration(ms);
}

/** Decimal hours, the unit a coach reports. */
export function formatHours(ms: number): string {
  return (ms / 3_600_000).toFixed(1);
}

export type ClubTotals = {
  /** Every recorded minute, including visits still in progress. */
  totalMs: number;
  /** Members who have attended at least once. */
  attendees: number;
  /** Members on the roster who have never signed in. */
  neverAttended: number;
  sessions: number;
  /** Sessions still open right now. */
  openSessions: number;
  /** Sessions a job closed rather than a real sign-out, so hours are estimates. */
  autoClosed: number;
  averageSessionMs: number;
};

/**
 * The numbers a coach reports at the end of a season.
 *
 * Deactivated members are counted here even though the kiosk hides them: their
 * hours happened, and dropping them would make the club total disagree with the
 * sum of the per-member rows below it.
 */
export function clubTotals(
  members: Member[],
  sessions: Session[],
  now: number,
): ClubTotals {
  const attended = new Set(sessions.map((s) => s.memberId));
  const totalMs = sessions.reduce((sum, s) => sum + sessionMs(s, now), 0);
  return {
    totalMs,
    attendees: attended.size,
    neverAttended: members.filter((m) => !attended.has(m.id)).length,
    sessions: sessions.length,
    openSessions: sessions.filter((s) => s.signedOutAt === null && !isForgotten(s, now)).length,
    autoClosed: sessions.filter((s) => s.autoClosed).length,
    averageSessionMs: sessions.length === 0 ? 0 : Math.round(totalMs / sessions.length),
  };
}

/**
 * Every member by name, for the analytics table. Unlike the kiosk roster this
 * keeps deactivated members, so a season's report still accounts for someone
 * who left in March.
 */
export function alphabetical(
  members: Member[],
  sessions: Session[],
  now: number,
): MemberStanding[] {
  const byMember = bucketByMember(sessions);
  return members
    .map((m) => standingFrom(m, byMember.get(m.id) ?? EMPTY, now))
    .sort(byName);
}

/**
 * A fingerprint covering everything a tile draws: who exists, their name, their
 * photograph, their groups, and whether they are active. Any change to those
 * changes this, so a kiosk holding a stale roster notices on the next tap.
 */
export function rosterVersion(members: Member[]): string {
  let hash = 2166136261;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
  };
  for (const m of [...members].sort((a, b) => a.id.localeCompare(b.id))) {
    feed(m.id);
    feed(m.firstName);
    feed(m.lastName);
    feed(m.active ? "1" : "0");
    feed(m.groupIds.join(","));
    // The photo itself is large; its length moves whenever it is replaced.
    feed(String(m.photoUrl?.length ?? 0));
  }
  return `${members.length}-${(hash >>> 0).toString(36)}`;
}
