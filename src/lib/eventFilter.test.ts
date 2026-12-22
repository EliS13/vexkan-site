import { describe, expect, it } from "vitest";
import { filterEvents, isFiltering, NO_FILTER } from "./eventFilter";
import { mapVexEvent } from "./vexEvents";

const event = (sku: string, code: string, start?: string, end?: string) =>
  mapVexEvent({ id: 1, sku, name: sku, start, end, program: { code } });

const events = [
  event("jan", "V5RC", "2027-01-09T00:00:00-05:00", "2027-01-09T00:00:00-05:00"),
  event("feb", "VIQRC", "2027-02-12T00:00:00-05:00", "2027-02-14T00:00:00-05:00"),
  event("tba", "V5RC"),
];
const ids = (f: Partial<typeof NO_FILTER>) =>
  filterEvents(events, { ...NO_FILTER, ...f }).map((e) => e.id);

describe("filterEvents", () => {
  it("shows everything until something is chosen", () => {
    expect(ids({})).toEqual(["jan", "feb", "tba"]);
    expect(isFiltering(NO_FILTER)).toBe(false);
  });

  it("filters by competition type", () => {
    expect(ids({ family: "iq" })).toEqual(["feb"]);
    expect(ids({ family: "v5" })).toEqual(["jan", "tba"]);
  });

  it("keeps an event that is partly inside the range", () => {
    expect(ids({ from: "2027-02-13" })).toEqual(["feb"]);
    expect(ids({ from: "2027-02-14", to: "2027-02-14" })).toEqual(["feb"]);
    expect(ids({ from: "2027-02-15" })).toEqual([]);
  });

  it("takes one end of the range, both, or both the wrong way round", () => {
    expect(ids({ to: "2027-01-09" })).toEqual(["jan"]);
    expect(ids({ from: "2027-01-01", to: "2027-02-12" })).toEqual(["jan", "feb"]);
    expect(ids({ from: "2027-02-12", to: "2027-01-01" })).toEqual(["jan", "feb"]);
  });

  it("combines type and dates", () => {
    expect(ids({ family: "v5", from: "2027-02-01" })).toEqual([]);
  });
});
