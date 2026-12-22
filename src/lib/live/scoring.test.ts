import { describe, expect, it } from "vitest";
import { LIVE_SCHEDULE, LIVE_TEAMS } from "@/content/club/liveEvent";
import {
  bagsTotal, eventStats, matchViews, nowAndNext, parseSide, standings,
  type MatchRecord,
} from "./scoring";

const totals = (match: number, red: number, blue: number): MatchRecord => ({
  match, status: "final", red: { total: red }, blue: { total: blue },
});
const table = (records: MatchRecord[]) => standings(matchViews(records));

describe("schedule", () => {
  it("gives every team five matches and every pair exactly one meeting", () => {
    const pairs = LIVE_SCHEDULE.map((m) => [m.red, m.blue].sort().join());
    expect(new Set(pairs).size).toBe(15);
    for (const key of Object.keys(LIVE_TEAMS)) {
      expect(LIVE_SCHEDULE.filter((m) => m.red === key || m.blue === key)).toHaveLength(5);
    }
  });
});

describe("scoring", () => {
  it("weights the levels 1, 3, 6 and 12", () => {
    expect(bagsTotal({ floor: 1, bottom: 0, middle: 0, top: 0 })).toBe(1);
    expect(bagsTotal({ floor: 0, bottom: 1, middle: 0, top: 0 })).toBe(3);
    expect(bagsTotal({ floor: 0, bottom: 0, middle: 1, top: 0 })).toBe(6);
    expect(bagsTotal({ floor: 0, bottom: 0, middle: 0, top: 1 })).toBe(12);
    expect(bagsTotal({ floor: 4, bottom: 3, middle: 2, top: 1 })).toBe(37);
  });
});

describe("standings", () => {
  it("gives both teams the whole combined score", () => {
    // E and A make 30 + 5 together, C and D make 20 + 20.
    const rows = table([totals(1, 30, 5), totals(2, 20, 20)]);
    expect(rows.slice(0, 4).map((r) => [r.rank, r.team, r.points])).toEqual([
      [1, "595C", 40], [1, "595D", 40], [3, "595A", 35], [3, "595E", 35],
    ]);
  });

  it("adds up combined scores, and only the team's own bean bags", () => {
    const [top] = table([
      {
        match: 1, status: "final",
        red: { bags: { floor: 4, bottom: 3, middle: 2, top: 1 } },
        blue: { bags: { floor: 0, bottom: 0, middle: 0, top: 5 } },
      },
      totals(3, 10, 20),
    ]);
    expect(top).toMatchObject({
      team: "595E", played: 2, points: 127, average: 63.5, highest: 97,
      bags: { floor: 4, bottom: 3, middle: 2, top: 1 }, uncounted: 1,
    });
  });
});

describe("now and next", () => {
  const at = (records: MatchRecord[]) => {
    const { playing, next } = nowAndNext(matchViews(records));
    return [playing?.number, next?.number];
  };
  it("moves through the schedule", () => {
    expect(at([])).toEqual([undefined, 1]);
    expect(at([{ match: 1, status: "playing" }])).toEqual([1, 2]);
    expect(at([totals(1, 1, 0)])).toEqual([undefined, 2]);
  });
  it("comes back to a skipped match at the end", () => {
    expect(at([{ match: 5, status: "playing" }])).toEqual([5, 6]);
    expect(at([{ match: 15, status: "playing" }])).toEqual([15, 1]);
  });
  it("has nothing left when all fifteen are final", () => {
    expect(at(LIVE_SCHEDULE.map((m) => totals(m.number, 1, 0)))).toEqual([undefined, undefined]);
  });
});

describe("event stats", () => {
  it("is empty before any result", () => {
    expect(eventStats(matchViews([]))).toEqual({ highest: [], average: 0, bags: 0, uncounted: 0 });
  });
  it("uses combined scores", () => {
    const stats = eventStats(matchViews([
      totals(1, 40, 10),
      totals(2, 30, 31),
      {
        match: 3, status: "final",
        red: { bags: { floor: 1, bottom: 1, middle: 1, top: 1 } },
        blue: { bags: { floor: 2, bottom: 0, middle: 0, top: 0 } },
      },
    ]));
    expect(stats.highest.map((m) => [m.number, m.score!.combined])).toEqual([[2, 61]]);
    expect(stats.average).toBe(45);
    expect(stats.bags).toBe(6);
    expect(stats.uncounted).toBe(4);
  });
});

describe("parseSide", () => {
  it("accepts zero and refuses anything that is not a whole count", () => {
    expect(parseSide({ total: 0 })).toEqual({ total: 0 });
    for (const bad of [null, {}, { total: "5" }, { total: -1 }, { total: 1.5 }, { total: 1e9 },
      { bags: { floor: 1 } }, { bags: { floor: 1, bottom: 0, middle: 0, top: -1 } }]) {
      expect(parseSide(bad)).toBeNull();
    }
  });
});
