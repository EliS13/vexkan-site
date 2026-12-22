import {
  LEVELS,
  LIVE_SCHEDULE,
  LIVE_TEAMS,
  type LevelKey,
  type TeamKey,
} from "@/content/club/liveEvent";

/**
 * Everything /live shows, worked out from the saved matches on every read.
 * Nothing here is stored, so an edited or cleared score can never leave a
 * stale standing behind.
 */

export type Bags = Record<LevelKey, number>;

/** One team's score: bean bags counted per level, or just the final total. */
export type Side = { bags: Bags } | { total: number };

/** What is saved. A match with no record is upcoming. */
export type MatchRecord =
  | { match: number; status: "playing" }
  | { match: number; status: "final"; red: Side; blue: Side };

/** `now` is the server's clock just before the scores were read. */
export type LiveScores = { matches: MatchRecord[]; now: number };

export type Alliance = "red" | "blue";

export type MatchView = {
  number: number;
  time: string;
  red: TeamKey;
  blue: TeamKey;
  status: "upcoming" | "playing" | "final";
  score: {
    red: number;
    blue: number;
    winner: Alliance | "tie";
    sides: Record<Alliance, Side>;
  } | null;
};

export function emptyBags(): Bags {
  return { top: 0, middle: 0, bottom: 0, floor: 0 };
}

export function bagsTotal(bags: Bags): number {
  return LEVELS.reduce((sum, l) => sum + bags[l.key] * l.points, 0);
}

export function sideTotal(side: Side): number {
  return "bags" in side ? bagsTotal(side.bags) : side.total;
}

export function matchViews(records: readonly MatchRecord[]): MatchView[] {
  return LIVE_SCHEDULE.map((m) => {
    const record = records.find((r) => r.match === m.number);
    if (!record) return { ...m, status: "upcoming", score: null };
    if (record.status === "playing") return { ...m, status: "playing", score: null };

    const red = sideTotal(record.red);
    const blue = sideTotal(record.blue);
    return {
      ...m,
      status: "final",
      score: {
        red,
        blue,
        winner: red === blue ? "tie" : red > blue ? "red" : "blue",
        sides: { red: record.red, blue: record.blue },
      },
    };
  });
}

export type Standing = {
  key: TeamKey;
  team: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  ties: number;
  points: number;
  average: number;
  highest: number;
  bags: Bags;
  /** Matches saved as a total only, so their bean bags are not in `bags`. */
  uncounted: number;
};

/** Most wins first, then total points. Teams level on both share a rank. */
export function standings(views: readonly MatchView[]): Standing[] {
  const rows = (Object.keys(LIVE_TEAMS) as TeamKey[]).map((key) => {
    const row: Standing = {
      key, team: LIVE_TEAMS[key], rank: 0, played: 0, wins: 0, losses: 0, ties: 0,
      points: 0, average: 0, highest: 0, bags: emptyBags(), uncounted: 0,
    };
    for (const m of views) {
      if (!m.score || (m.red !== key && m.blue !== key)) continue;
      const alliance = m.red === key ? "red" : "blue";
      const total = m.score[alliance];
      const side = m.score.sides[alliance];

      row.played++;
      row.points += total;
      row.highest = Math.max(row.highest, total);
      if (m.score.winner === "tie") row.ties++;
      else if (m.score.winner === alliance) row.wins++;
      else row.losses++;

      if ("bags" in side) for (const l of LEVELS) row.bags[l.key] += side.bags[l.key];
      else row.uncounted++;
    }
    row.average = row.played ? row.points / row.played : 0;
    return row;
  });

  rows.sort((a, b) => b.wins - a.wins || b.points - a.points);
  rows.forEach((row, i) => {
    const above = rows[i - 1];
    const level = above && above.wins === row.wins && above.points === row.points;
    row.rank = level ? above.rank : i + 1;
  });
  return rows;
}

/**
 * The match on the field and the one after it. "After" looks past the current
 * match first, so a skipped match does not sit in the Next slot all afternoon,
 * and comes back round to it at the end.
 */
export function nowAndNext(views: readonly MatchView[]) {
  const playing = views.find((m) => m.status === "playing") ?? null;
  const upcoming = views.filter((m) => m.status === "upcoming");
  const next = upcoming.find((m) => playing && m.number > playing.number) ?? upcoming[0] ?? null;
  return { playing, next };
}

export type EventStats = {
  /** Every team score equal to the best of the day. Empty before any result. */
  highest: { match: number; team: TeamKey; score: number }[];
  /** Every match decided by the smallest margin. */
  closest: { view: MatchView; margin: number }[];
  bags: number;
  /** Team scores saved as a total only, so not counted in `bags`. */
  uncounted: number;
};

export function eventStats(views: readonly MatchView[]): EventStats {
  const scores: EventStats["highest"] = [];
  const margins: EventStats["closest"] = [];
  let bags = 0;
  let uncounted = 0;

  for (const view of views) {
    if (!view.score) continue;
    margins.push({ view, margin: Math.abs(view.score.red - view.score.blue) });
    for (const alliance of ["red", "blue"] as const) {
      scores.push({ match: view.number, team: view[alliance], score: view.score[alliance] });
      const side = view.score.sides[alliance];
      if ("bags" in side) bags += LEVELS.reduce((n, l) => n + side.bags[l.key], 0);
      else uncounted++;
    }
  }

  const best = Math.max(...scores.map((s) => s.score));
  const least = Math.min(...margins.map((m) => m.margin));
  return {
    highest: scores.filter((s) => s.score === best),
    closest: margins.filter((m) => m.margin === least),
    bags,
    uncounted,
  };
}

/* ------------------------------------------------------- checking what is sent */

const MAX_BAGS = 200;
const MAX_TOTAL = 2000;

function wholeNumber(value: unknown, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
}

/** Reads one team's score from a request, or null if it is not a valid one. */
export function parseSide(value: unknown): Side | null {
  if (typeof value !== "object" || value === null) return null;
  const { bags, total } = value as { bags?: unknown; total?: unknown };

  if (typeof bags === "object" && bags !== null) {
    const clean = emptyBags();
    for (const { key } of LEVELS) {
      const count = (bags as Record<string, unknown>)[key];
      if (!wholeNumber(count, MAX_BAGS)) return null;
      clean[key] = count;
    }
    return { bags: clean };
  }
  return wholeNumber(total, MAX_TOTAL) ? { total } : null;
}

export function isMatchNumber(value: unknown): value is number {
  return LIVE_SCHEDULE.some((m) => m.number === value);
}
