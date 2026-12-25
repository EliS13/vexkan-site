import { describe, expect, it } from "vitest";
import { SHEETS, getSheet, getTable } from "@/content/book/worksheets";
import { EMPTY, fieldKeys, parseState, PHOTO_LIMIT, sheetProgress, withDone, withValue } from "./sheetState";
import { betterFor, calculate, countPasses, summarize } from "./maths";
import { makeBackup, readBackup } from "./backup";

const NOW = "2026-12-24T12:00:00.000Z";
const sheet = (slug: string) => getSheet(slug)!;

describe("sheet answers", () => {
  it("gives every box on a sheet its own key", () => {
    for (const s of SHEETS) {
      const keys = fieldKeys(s);
      expect(new Set(keys).size, s.letter).toBe(keys.length);
      expect(keys.length, s.letter).toBeGreaterThan(1);
    }
  });

  it("drops a box that is emptied, so a cleared sheet reads as not started", () => {
    const typed = withValue(EMPTY, "team", "Bolts", NOW);
    expect(sheetProgress(typed)).toBe("started");
    expect(sheetProgress(withValue(typed, "team", "", NOW))).toBe("new");
    expect(sheetProgress(withDone(typed, true, NOW))).toBe("done");
  });

  it("reads damaged or old storage as an empty sheet, never a crash", () => {
    for (const raw of [null, "", "{", "[]", "7", '{"values":3}', '{"values":{"a":5}}'])
      expect(sheetProgress(parseState(raw)), String(raw)).toBe("new");
    expect(parseState('{"values":{"a":"x","__proto__":{"b":1}},"done":true}').values).toEqual({ a: "x" });
  });
});

const table = (slug: string, id: string) => getTable(sheet(slug), id)!;

describe("the maths", () => {
  it("counts passes out of ten, and says nothing on an unused sheet", () => {
    const runs = table("ten-run-autonomous-check", "runs");
    expect(countPasses(runs, 1, {})).toBeNull();
    expect(countPasses(runs, 1, { "runs.0.1": "1", "runs.9.1": "1" })).toEqual({ passes: 2, outOf: 10 });
    /* Ten failed runs is a real result, not an empty sheet. */
    expect(countPasses(runs, 1, { "runs.0.2": "hit the wall" })).toEqual({ passes: 0, outOf: 10 });
  });

  it("averages a test log's times and scores apart, and counts its passes", () => {
    const runs = table("one-change-test-log", "runs");
    const v = {
      "runs.0.1.0": "42s", "runs.0.1.1": "18", "runs.0.2": "1",
      "runs.1.1.0": "40s", "runs.1.1.1": "jam",
      "runs.2.3.1": "20", "runs.2.4": "1", "runs.3.3.1": "25", "runs.3.4": "1",
    };
    const row = (c: number) => calculate(runs, 5, c, v);
    expect(row(1)).toEqual([{ name: "Time", value: "41" }, { name: "Score", value: "18" }]);
    expect(row(2)).toEqual([{ value: "1 / 5" }]);
    expect(row(3)).toEqual([{ name: "Score", value: "22.5" }]);
    expect(row(4)).toEqual([{ value: "2 / 5" }]);
    expect(calculate(runs, 5, 1, {})).toEqual([]);
  });

  it("adds up each idea, including the row people name themselves", () => {
    const scores = table("pick-a-design", "scores");
    const v = { "scores.0.1": "5", "scores.1.1": "3", "scores.5.1": "4", "scores.5.0": "Fits in 18 inches", "scores.0.2": "2" };
    expect([1, 2, 3].map((c) => calculate(scores, 6, c, v))).toEqual([[{ value: "12" }], [{ value: "2" }], []]);
  });

  it("shows each driver's average and worst try, for A and B apart", () => {
    const drivers = table("driver-sections", "drivers");
    const v: Record<string, string> = {
      "drivers.0.1": "8", "drivers.0.2": "10", "drivers.0.3": "6",
      "drivers.0.6": "4", "drivers.1.1": "1",
    };
    const row = (c: number, values = v) => calculate(drivers, 0, c, values)[0]?.value;
    expect([row(4), row(5), row(9), row(10)]).toEqual(["8", "6", "4", "4"]);
    expect(row(5, { ...v, "drivers.better": "less" })).toBe("10");
    expect(calculate(drivers, 2, 4, v)).toEqual([]);
  });

  it("guesses that clock times are better low, until someone says otherwise", () => {
    const drivers = table("driver-sections", "drivers");
    expect(betterFor(drivers, { "drivers.0.1": "12" })).toBe("more");
    expect(betterFor(drivers, { "drivers.0.1": "1:05" })).toBe("less");
    expect(betterFor(drivers, { "drivers.0.1": "1:05", "drivers.better": "more" })).toBe("more");
  });

  it("understands times the way people write them", () => {
    expect(summarize(["12.5s", "13 sec", "12,0"], "less")).toEqual({ average: "12.5", worst: "13" });
    expect(summarize(["1:05", "0:55"])).toEqual({ average: "1:00", worst: "1:05" });
    expect(summarize(["0:59.8", "0:59.9"])).toMatchObject({ average: "0:59.9" });
    expect(summarize(["0:59.96", "1:00"])).toMatchObject({ average: "1:00" });
  });

  it("ignores words instead of guessing", () => {
    expect(summarize(["missed", "", "-"])).toBeNull();
    expect(summarize(["missed", "4", "6"])).toEqual({ average: "5", worst: "4" });
  });
});

describe("photos", () => {
  const photo = "data:image/jpeg;base64,/9j/4AAQ==";
  const read = (v: string) => parseState(JSON.stringify({ values: { "sketch.photo": v } })).values;

  it("keeps a photo whole", () => expect(read(photo)).toEqual({ "sketch.photo": photo }));

  it("drops anything that isn't a small picture this site made", () => {
    for (const bad of [
      "https://example.com/a.jpg",
      "data:image/svg+xml;base64,PHN2Zz4=",
      'data:image/jpeg;base64,x" onerror="alert(1)',
      `data:image/jpeg;base64,${"A".repeat(PHOTO_LIMIT)}`,
    ])
      expect(read(bad), bad.slice(0, 40)).toEqual({});
  });
});

describe("the backup file", () => {
  const saved = { "design-brief": withValue(EMPTY, "team", "Bolts", NOW), "driver-sections": EMPTY };

  it("round-trips, leaving out untouched sheets", () => {
    const back = readBackup(makeBackup(saved, NOW));
    expect(back).toEqual({ ok: true, sheets: { "design-brief": saved["design-brief"] } });
  });

  it("refuses files that are not a backup", () => {
    for (const bad of ["", "{", "[]", '{"app":"other","sheets":{}}', '{"app":"built-to-compete"}'])
      expect(readBackup(bad).ok, bad).toBe(false);
  });

  it("keeps only real sheets and real boxes", () => {
    const file = JSON.stringify({
      app: "built-to-compete",
      sheets: {
        "design-brief": { values: { team: "Bolts", nope: "x", game: 4 }, done: "yes" },
        "made-up": { values: { a: "b" } },
      },
    });
    const back = readBackup(file);
    expect(back.ok && Object.keys(back.sheets)).toEqual(["design-brief"]);
    expect(back.ok && back.sheets["design-brief"]).toMatchObject({ values: { team: "Bolts" }, done: false });
  });

  it("says so when a real backup has nothing in it", () => {
    expect(readBackup('{"app":"built-to-compete","sheets":{}}').ok).toBe(false);
  });

  it("covers every box on every sheet", () => {
    const all = Object.fromEntries(
      SHEETS.map((s) => [
        s.slug,
        fieldKeys(s).reduce(
          (st, k) => withValue(st, k, k.endsWith(".photo") ? "data:image/jpeg;base64,/9j/" : "1", NOW),
          EMPTY
        ),
      ])
    );
    expect(readBackup(makeBackup(all, NOW))).toEqual({ ok: true, sheets: all });
    expect(sheet("driver-sections")).toBeDefined();
  });
});
