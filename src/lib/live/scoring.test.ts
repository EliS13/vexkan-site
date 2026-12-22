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
  it("puts wins ahead of points", () => {
    // 595A wins 2-1; 595C loses 99-100. C has far more points and no win.
    const rows = table([totals(1, 1, 2), totals(2, 99, 100)]);
    expect(rows.map((r) => r.team).slice(0, 3)).toEqual(["595D", "595A", "595C"]);
  });

  it("does not count a tie as a win for either team", () => {
    const rows = table([totals(1, 50, 50), totals(2, 1, 0)]);
    expect(rows[0]).toMatchObject({ team: "595C", wins: 1 });
    for (const team of ["595E", "595A"]) {
      expect(rows.find((r) => r.team === team)).toMatchObject({ rank: 2, wins: 0, losses: 0, ties: 1 });
    }
    // Two teams share second, so the next one is fourth.
    expect(rows[3].rank).toBe(4);
  });

  it("adds up bean bags, and says which matches have none to add", () => {
    const [top] = table([
      {
        match: 1, status: "final",
        red: { bags: { floor: 4, bottom: 3, middle: 2, top: 1 } },
        blue: { total: 5 },
      },
      totals(3, 10, 20),
    ]);
    expect(top).toMatchObject({
      team: "595E", played: 2, wins: 2, points: 57, average: 28.5, highest: 37,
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
    expect(eventStats(matchViews([]))).toEqual({ highest: [], closest: [], bags: 0, uncounted: 0 });
  });
  it("finds the highest score, the closest match and the bean bags", () => {
    const stats = eventStats(matchViews([
      totals(1, 40, 10),
      totals(2, 20, 21),
      {
        match: 3, status: "final",
        red: { bags: { floor: 1, bottom: 1, middle: 1, top: 1 } },
        blue: { bags: { floor: 2, bottom: 0, middle: 0, top: 0 } },
      },
    ]));
    expect(stats.highest).toEqual([{ match: 1, team: "E", score: 40 }]);
    expect(stats.closest.map((c) => [c.view.number, c.margin])).toEqual([[2, 1]]);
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
