import {
  LEVELS,
  LIVE_SCHEDULE,
  LIVE_TEAMS,
  type LevelKey,
  type TeamKey,
} from "@/content/club/liveEvent";

/**
 * Teamwork scoring: the two teams in a match play together, their points are
 * added up, and both teams get the whole combined score. There are no wins.
 *
 * Everything /live shows is worked out from the saved matches on every read.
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
    /** Red and blue added together, which is what both teams earn. */
    combined: number;
    red: number;
    blue: number;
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
        combined: red + blue,
        red,
        blue,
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
  /** Combined scores of every match the team played, added up. */
  points: number;
  average: number;
  highest: number;
  /** Bean bags the team scored itself, not its partners'. */
  bags: Bags;
  /** Matches saved as a total only, so their bean bags are not in `bags`. */
  uncounted: number;
};

/** Most total points first. Teams with the same points share a rank. */
export function standings(views: readonly MatchView[]): Standing[] {
  const rows = (Object.keys(LIVE_TEAMS) as TeamKey[]).map((key) => {
    const row: Standing = {
      key, team: LIVE_TEAMS[key], rank: 0, played: 0,
      points: 0, average: 0, highest: 0, bags: emptyBags(), uncounted: 0,
    };
    for (const m of views) {
      if (!m.score || (m.red !== key && m.blue !== key)) continue;
      const { combined, sides } = m.score;
      const side = m.red === key ? sides.red : sides.blue;

      row.played++;
      row.points += combined;
      row.highest = Math.max(row.highest, combined);

      if ("bags" in side) for (const l of LEVELS) row.bags[l.key] += side.bags[l.key];
      else row.uncounted++;
    }
    row.average = row.played ? row.points / row.played : 0;
    return row;
  });

  rows.sort((a, b) => b.points - a.points);
  rows.forEach((row, i) => {
    const above = rows[i - 1];
    row.rank = above && above.points === row.points ? above.rank : i + 1;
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
  /** Every match equal to the best combined score. Empty before any result. */
  highest: MatchView[];
  /** Average combined score per match. */
  average: number;
  bags: number;
  /** Team scores saved as a total only, so not counted in `bags`. */
  uncounted: number;
};

export function eventStats(views: readonly MatchView[]): EventStats {
  const played = views.filter((v) => v.score);
  const scores = played.map((v) => v.score!.combined);
  const sides = played.flatMap((v) => [v.score!.sides.red, v.score!.sides.blue]);
  const best = Math.max(...scores);
  return {
    highest: played.filter((v) => v.score!.combined === best),
    average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
    bags: sides.reduce(
      (sum, side) => sum + ("bags" in side ? LEVELS.reduce((n, l) => n + side.bags[l.key], 0) : 0),
      0,
    ),
    uncounted: sides.filter((side) => !("bags" in side)).length,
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
