/**
 * The teams and schedule behind /live, the tournament's live results.
 *
 * To change a team number, change it here and nowhere else. The schedule
 * refers to teams by slot (the letter on the left) and saved scores refer only
 * to match numbers, so a renamed team keeps its results.
 */
export const LIVE_TEAMS = {
  Y: "595Y",
  B: "595B",
  C: "595C",
  D: "595D",
  A: "595A",
  E: "595E",
} as const;

export type TeamKey = keyof typeof LIVE_TEAMS;

export type ScheduledMatch = { number: number; time: string; red: TeamKey; blue: TeamKey };

/** Times are plain text, PM, exactly as printed. Never parse or convert them. */
export const LIVE_SCHEDULE: readonly ScheduledMatch[] = [
  { number: 1, time: "3:15", red: "E", blue: "A" },
  { number: 2, time: "3:19", red: "C", blue: "D" },
  { number: 3, time: "3:23", red: "B", blue: "E" },
  { number: 4, time: "3:27", red: "Y", blue: "C" },
  { number: 5, time: "3:31", red: "B", blue: "A" },
  { number: 6, time: "3:35", red: "D", blue: "E" },
  { number: 7, time: "3:39", red: "A", blue: "C" },
  { number: 8, time: "3:43", red: "Y", blue: "D" },
  { number: 9, time: "3:47", red: "C", blue: "B" },
  { number: 10, time: "3:51", red: "E", blue: "Y" },
  { number: 11, time: "3:55", red: "A", blue: "D" },
  { number: 12, time: "3:59", red: "B", blue: "Y" },
  { number: 13, time: "4:03", red: "E", blue: "C" },
  { number: 14, time: "4:07", red: "A", blue: "Y" },
  { number: 15, time: "4:11", red: "D", blue: "B" },
];

/** Where a bean bag can land, and what each one is worth. */
export const LEVELS = [
  { key: "top", label: "Top", points: 12 },
  { key: "middle", label: "Middle", points: 6 },
  { key: "bottom", label: "Bottom", points: 3 },
  { key: "floor", label: "Floor", points: 1 },
] as const;

export type LevelKey = (typeof LEVELS)[number]["key"];
