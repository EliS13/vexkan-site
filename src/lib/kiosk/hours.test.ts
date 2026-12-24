import { describe, it, expect } from "vitest";
import {
  alphabetical,
  alongsideMs,
  clubTotals,
  countSignedIn,
  formatDuration,
  formatElapsed,
  formatHours,
  isSignedIn,
  leaderboard,
  openSessionFor,
  placeOf,
  recentVisits,
  rosterOrder,
  seasonLeaderboard,
  seasonStart,
  FORGOTTEN_AFTER_MS,
  FORGOTTEN_CREDIT_MS,
  forgottenCreditMs,
  LONG_STAY_CREDIT_MS,
  LONG_STAY_MEMBER_IDS,
  isForgotten,
  sessionEnd,
  sessionMs,
  standingFor,
  totalMsFor,
  visitsByDay,
} from "./hours";
import type { Member, Session } from "./types";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-08-16T19:00:00.000Z");

function member(id: string, firstName: string, lastName: string, active = true): Member {
  return {
    id,
    firstName,
    lastName,
    photoUrl: null,
    active,
    groupIds: [],
    faceEmbedding: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

function session(
  id: string,
  memberId: string,
  inAt: string,
  outAt: string | null = null,
): Session {
  return {
    id,
    memberId,
    signedInAt: inAt,
    signedOutAt: outAt,
    autoClosed: false,
    verified: false,
    note: null,
  };
}

describe("presence", () => {
  it("reads a member with an open session as signed in", () => {
    const s = [session("s1", "m1", "2026-08-16T17:00:00.000Z")];
    expect(isSignedIn(s, "m1", NOW)).toBe(true);
    expect(openSessionFor(s, "m1", NOW)?.id).toBe("s1");
  });

  it("reads a member whose sessions are all closed as signed out", () => {
    const s = [session("s1", "m1", "2026-08-16T15:00:00.000Z", "2026-08-16T17:00:00.000Z")];
    expect(isSignedIn(s, "m1", NOW)).toBe(false);
    expect(openSessionFor(s, "m1", NOW)).toBeUndefined();
  });

  it("reads a member with no sessions at all as signed out", () => {
    expect(isSignedIn([], "m1", NOW)).toBe(false);
  });

  it("does not let one member's open session mark another present", () => {
    const s = [session("s1", "m1", "2026-08-16T17:00:00.000Z")];
    expect(isSignedIn(s, "m2", NOW)).toBe(false);
  });
});

describe("sessionMs", () => {
  it("measures a closed session between its own stamps", () => {
    const s = session("s1", "m1", "2026-08-16T15:00:00.000Z", "2026-08-16T17:30:00.000Z");
    expect(sessionMs(s, NOW)).toBe(2.5 * HOUR);
  });

  it("measures an open session up to now, not to the end of time", () => {
    const s = session("s1", "m1", "2026-08-16T17:00:00.000Z");
    expect(sessionMs(s, NOW)).toBe(2 * HOUR);
  });

  it("clamps a backwards session to zero rather than subtracting hours", () => {
    const s = session("s1", "m1", "2026-08-16T18:00:00.000Z", "2026-08-16T17:00:00.000Z");
    expect(sessionMs(s, NOW)).toBe(0);
  });

  it("returns zero for an unparseable stamp instead of NaN", () => {
    const s = session("s1", "m1", "not a date");
    expect(sessionMs(s, NOW)).toBe(0);
  });
});

describe("totalMsFor", () => {
  it("sums every session a member has", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m1", "2026-08-12T15:00:00.000Z", "2026-08-12T18:00:00.000Z"),
    ];
    expect(totalMsFor(s, "m1", NOW)).toBe(5 * HOUR);
  });

  it("counts the open session's elapsed time in the running total", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m1", "2026-08-16T18:00:00.000Z"),
    ];
    expect(totalMsFor(s, "m1", NOW)).toBe(3 * HOUR);
  });

  it("ignores other members' sessions", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T20:00:00.000Z"),
    ];
    expect(totalMsFor(s, "m1", NOW)).toBe(2 * HOUR);
  });

  it("is zero for a member who has never signed in", () => {
    expect(totalMsFor([], "m1", NOW)).toBe(0);
  });
});

describe("rosterOrder", () => {
  const members = [
    member("m1", "Priya", "Anand"),
    member("m2", "Ben", "Cardoso"),
    member("m3", "Zoë", "Whitfield"),
  ];

  it("puts signed-in members first, then sorts the rest by name", () => {
    const s = [session("s1", "m3", "2026-08-16T18:00:00.000Z")];
    expect(rosterOrder(members, s, NOW).map((r) => r.member.id)).toEqual(["m3", "m2", "m1"]);
  });

  it("sorts alphabetically when nobody is in", () => {
    expect(rosterOrder(members, [], NOW).map((r) => r.member.id)).toEqual(["m2", "m1", "m3"]);
  });

  /*
   * Fixture surnames run A, C, W while the first names run P, B, Z, so this
   * only passes under first-name ordering. Tiles show "Ben C.", and that is
   * what a member scans for.
   */
  it("orders by first name rather than surname", () => {
    const order = rosterOrder(members, [], NOW).map((r) => r.member.firstName);
    expect(order).toEqual(["Ben", "Priya", "Zoë"]);
  });

  it("sorts signed-in members among themselves by name", () => {
    const s = [
      session("s1", "m3", "2026-08-16T18:00:00.000Z"),
      session("s2", "m2", "2026-08-16T18:30:00.000Z"),
    ];
    expect(rosterOrder(members, s, NOW).map((r) => r.member.id)).toEqual(["m2", "m3", "m1"]);
  });

  it("leaves deactivated members off the kiosk entirely", () => {
    const withGone = [...members, member("m4", "Gone", "Away", false)];
    expect(rosterOrder(withGone, [], NOW).map((r) => r.member.id)).not.toContain("m4");
  });
});

describe("leaderboard", () => {
  const members = [member("m1", "Priya", "Anand"), member("m2", "Ben", "Cardoso")];

  it("ranks by total hours, most first", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T16:00:00.000Z"),
      session("s2", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T20:00:00.000Z"),
    ];
    expect(leaderboard(members, s, NOW).map((r) => r.member.id)).toEqual(["m2", "m1"]);
  });

  it("breaks ties alphabetically so the order does not jitter between renders", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
    ];
    expect(leaderboard(members, s, NOW).map((r) => r.member.id)).toEqual(["m2", "m1"]);
  });

  it("reports visit counts and current elapsed time alongside the total", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m1", "2026-08-16T18:00:00.000Z"),
    ];
    const top = leaderboard(members, s, NOW)[0];
    expect(top.member.id).toBe("m1");
    expect(top.visits).toBe(2);
    expect(top.currentMs).toBe(HOUR);
    expect(top.totalMs).toBe(3 * HOUR);
  });

  it("reports null current time for a member who is not in the room", () => {
    const s = [session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z")];
    expect(leaderboard(members, s, NOW)[0].currentMs).toBeNull();
  });
});

describe("countSignedIn", () => {
  it("counts only active members holding an open session", () => {
    const members = [member("m1", "A", "A"), member("m2", "B", "B"), member("m3", "C", "C", false)];
    const s = [
      session("s1", "m1", "2026-08-16T18:00:00.000Z"),
      session("s2", "m3", "2026-08-16T18:00:00.000Z"),
      session("s3", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
    ];
    expect(countSignedIn(members, s, NOW)).toBe(1);
  });
});

describe("formatting", () => {
  it.each([
    [0, "under a minute"],
    [30_000, "under a minute"],
    [60_000, "1m"],
    [45 * 60_000, "45m"],
    [HOUR, "1h"],
    [HOUR + 60_000, "1h 1m"],
    [2 * HOUR + 14 * 60_000, "2h 14m"],
  ])("formats %ims as %s", (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });

  it("reports decimal hours for the coach's column", () => {
    expect(formatHours(2.5 * HOUR)).toBe("2.5");
    expect(formatHours(0)).toBe("0.0");
  });
});

describe("clubTotals", () => {
  const members = [member("m1", "Priya", "Anand"), member("m2", "Ben", "Cardoso"), member("m3", "Zoe", "White")];

  it("sums every session across the club", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T18:00:00.000Z"),
    ];
    expect(clubTotals(members, s, NOW).totalMs).toBe(5 * HOUR);
  });

  it("counts distinct attendees, not sessions", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m1", "2026-08-12T15:00:00.000Z", "2026-08-12T17:00:00.000Z"),
    ];
    const totals = clubTotals(members, s, NOW);
    expect(totals.attendees).toBe(1);
    expect(totals.sessions).toBe(2);
    expect(totals.neverAttended).toBe(2);
  });

  it("includes a visit in progress in the total", () => {
    const s = [session("s1", "m1", "2026-08-16T18:00:00.000Z")];
    const totals = clubTotals(members, s, NOW);
    expect(totals.totalMs).toBe(HOUR);
    expect(totals.openSessions).toBe(1);
  });

  it("reports auto-closed sessions so estimated hours are visible", () => {
    const closed = { ...session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"), autoClosed: true };
    expect(clubTotals(members, [closed], NOW).autoClosed).toBe(1);
  });

  it("averages session length, and does not divide by zero", () => {
    const s = [
      session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T17:00:00.000Z"),
      session("s2", "m2", "2026-08-10T15:00:00.000Z", "2026-08-10T19:00:00.000Z"),
    ];
    expect(clubTotals(members, s, NOW).averageSessionMs).toBe(3 * HOUR);
    expect(clubTotals(members, [], NOW).averageSessionMs).toBe(0);
  });

  it("is all zeroes for a club that has never met", () => {
    expect(clubTotals(members, [], NOW)).toMatchObject({
      totalMs: 0, attendees: 0, sessions: 0, openSessions: 0, neverAttended: 3,
    });
  });
});

describe("alphabetical", () => {
  it("orders by first name regardless of hours", () => {
    const members = [member("m1", "Zoe", "Adams"), member("m2", "Ben", "Young")];
    const s = [session("s1", "m1", "2026-08-10T15:00:00.000Z", "2026-08-10T20:00:00.000Z")];
    expect(alphabetical(members, s, NOW).map((r) => r.member.firstName)).toEqual(["Ben", "Zoe"]);
  });

  it("keeps deactivated members, unlike the kiosk roster", () => {
    const members = [member("m1", "Gone", "Away", false), member("m2", "Here", "Now")];
    expect(alphabetical(members, [], NOW)).toHaveLength(2);
  });
});

describe("seasonStart", () => {
  it("runs from May 1st of the current year once May has arrived", () => {
    expect(seasonStart(Date.parse("2026-08-16T19:00:00.000Z"))).toBe("2026-05-01");
  });

  it("belongs to the previous May while it is still April", () => {
    expect(seasonStart(Date.parse("2026-04-30T19:00:00.000Z"))).toBe("2025-05-01");
  });

  it("rolls over on May 1st, read in the club's timezone", () => {
    // 04:00 UTC on May 1st is still 10pm on April 30th in Edmonton.
    expect(seasonStart(Date.parse("2026-05-01T04:00:00.000Z"))).toBe("2025-05-01");
    expect(seasonStart(Date.parse("2026-05-01T18:00:00.000Z"))).toBe("2026-05-01");
  });
});

describe("seasonLeaderboard", () => {
  const members = [member("m1", "Ada", "L"), member("m2", "Bea", "C")];

  it("ignores sessions from before the season", () => {
    const s = [
      session("s1", "m1", "2025-11-01T18:00:00.000Z", "2025-11-01T22:00:00.000Z"),
      session("s2", "m2", "2026-06-01T18:00:00.000Z", "2026-06-01T19:00:00.000Z"),
    ];
    const board = seasonLeaderboard(members, s, NOW);
    expect(board.map((r) => r.member.id)).toEqual(["m2", "m1"]);
    expect(board[1].totalMs).toBe(0);
  });

  it("keeps members who have not attended, on zero", () => {
    const board = seasonLeaderboard(members, [], NOW);
    expect(board).toHaveLength(2);
    expect(board.every((r) => r.totalMs === 0)).toBe(true);
  });
});

describe("placeOf", () => {
  const members = [member("m1", "Ada", "L"), member("m2", "Bea", "C"), member("m3", "Cy", "D")];

  it("numbers from one", () => {
    const s = [session("s1", "m2", "2026-06-01T18:00:00.000Z", "2026-06-01T22:00:00.000Z")];
    const board = seasonLeaderboard(members, s, NOW);
    expect(placeOf(board, "m2")).toBe(1);
  });

  it("gives tied members the same place", () => {
    const s = [
      session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T19:00:00.000Z"),
      session("s2", "m2", "2026-06-02T18:00:00.000Z", "2026-06-02T19:00:00.000Z"),
    ];
    const board = seasonLeaderboard(members, s, NOW);
    expect(placeOf(board, "m1")).toBe(1);
    expect(placeOf(board, "m2")).toBe(1);
    expect(placeOf(board, "m3")).toBe(3);
  });

  it("returns null for somebody not on the board", () => {
    expect(placeOf(seasonLeaderboard(members, [], NOW), "nobody")).toBeNull();
  });
});

describe("recentVisits", () => {
  it("returns the newest first, capped at the limit", () => {
    const s = [
      session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z"),
      session("s2", "m1", "2026-06-03T18:00:00.000Z", "2026-06-03T20:00:00.000Z"),
      session("s3", "m1", "2026-06-02T18:00:00.000Z", "2026-06-02T20:00:00.000Z"),
      session("s4", "m2", "2026-06-04T18:00:00.000Z", null),
    ];
    expect(recentVisits(s, "m1", 2).map((v) => v.id)).toEqual(["s2", "s3"]);
  });

  it("includes an open session", () => {
    const s = [session("s1", "m1", "2026-06-01T18:00:00.000Z", null)];
    expect(recentVisits(s, "m1")).toHaveLength(1);
  });
});

describe("visitsByDay", () => {
  it("puts the newest day first, and the newest visit first within it", () => {
    const s = [
      session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z"),
      session("s2", "m2", "2026-06-03T18:00:00.000Z", "2026-06-03T20:00:00.000Z"),
      session("s3", "m1", "2026-06-03T19:00:00.000Z", "2026-06-03T20:00:00.000Z"),
    ];
    expect(visitsByDay(s).map((d) => [d.day, d.visits.map((v) => v.id)])).toEqual([
      ["2026-06-03", ["s3", "s2"]],
      ["2026-06-01", ["s1"]],
    ]);
  });

  it("files an evening visit under the club's date, not the next day in UTC", () => {
    // 6:30pm on June 1 in Calgary is already June 2 in UTC.
    const s = [session("s1", "m1", "2026-06-02T00:30:00.000Z", "2026-06-02T02:30:00.000Z")];
    expect(visitsByDay(s)[0].day).toBe("2026-06-01");
  });

  it("keeps only the chosen member's visits, however many there are", () => {
    const s = Array.from({ length: 12 }, (_, i) =>
      session(`s${i}`, i % 2 ? "m2" : "m1", `2026-06-${10 + i}T18:00:00.000Z`),
    );
    const visits = visitsByDay(s, "m1").flatMap((d) => d.visits);
    expect(visits).toHaveLength(6);
    expect(visits.every((v) => v.memberId === "m1")).toBe(true);
  });
});

describe("formatElapsed", () => {
  it("says just now only for the first minute", () => {
    expect(formatElapsed(0)).toBe("just now");
    expect(formatElapsed(59_000)).toBe("just now");
  });

  it("reads as a duration once a minute has passed", () => {
    expect(formatElapsed(60_000)).toBe("1m");
    expect(formatElapsed(HOUR)).toBe("1h");
  });
});

describe("alongsideMs", () => {
  const eli = { ...member("e1", "Eli", "Seeliger") };
  const li = member("m1", "Michael", "Li");
  const lian = member("m2", "Michael", "Lian");
  const roster = [eli, li, lian];

  it("is zero for somebody with no companions listed", () => {
    const s = [session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z")];
    expect(alongsideMs(li, roster, s, NOW)).toBe(0);
  });

  it("counts a companion's session the member did not sign in for", () => {
    const s = [session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z")];
    expect(alongsideMs(eli, roster, s, NOW)).toBe(2 * HOUR);
  });

  it("counts an overlapping pair once, not twice", () => {
    const s = [
      session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z"),
      session("s2", "m2", "2026-06-01T18:30:00.000Z", "2026-06-01T20:00:00.000Z"),
    ];
    expect(alongsideMs(eli, roster, s, NOW)).toBe(2 * HOUR);
  });

  it("does not count time the member was signed in for themselves", () => {
    const s = [
      session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z"),
      session("s2", "e1", "2026-06-01T18:00:00.000Z", "2026-06-01T19:00:00.000Z"),
    ];
    expect(alongsideMs(eli, roster, s, NOW)).toBe(HOUR);
  });

  it("leaves the member's own total untouched", () => {
    const s = [session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z")];
    expect(totalMsFor(s, "e1", NOW)).toBe(0);
  });

  it("leaves the club total untouched", () => {
    const s = [session("s1", "m1", "2026-06-01T18:00:00.000Z", "2026-06-01T20:00:00.000Z")];
    expect(clubTotals(roster, s, NOW).totalMs).toBe(2 * HOUR);
  });
});

describe("forgotten sign-outs", () => {
  it("counts a visit closed days later as the two-hour credit", () => {
    const s = session("s1", "m1", "2026-08-10T21:00:00.000Z", "2026-08-14T18:00:00.000Z");
    expect(isForgotten(s, NOW)).toBe(true);
    expect(sessionMs(s, NOW)).toBe(FORGOTTEN_CREDIT_MS);
    expect(FORGOTTEN_CREDIT_MS).toBe(2 * HOUR);
  });

  it("counts a real long day in full, right up to the limit", () => {
    const twelve = session("s1", "m1", "2026-08-15T15:00:00.000Z", "2026-08-16T03:00:00.000Z");
    expect(isForgotten(twelve, NOW)).toBe(false);
    expect(sessionMs(twelve, NOW)).toBe(12 * HOUR);

    const atLimit = session(
      "s2",
      "m1",
      "2026-08-15T00:00:00.000Z",
      new Date(Date.parse("2026-08-15T00:00:00.000Z") + FORGOTTEN_AFTER_MS).toISOString(),
    );
    expect(sessionMs(atLimit, NOW)).toBe(FORGOTTEN_AFTER_MS);
  });

  it("treats a session open past the limit as not in the room", () => {
    const members = [member("m1", "A", "A")];
    const stale = [session("s1", "m1", "2026-08-14T19:00:00.000Z")];
    expect(isSignedIn(stale, "m1", NOW)).toBe(false);
    expect(openSessionFor(stale, "m1", NOW)).toBeUndefined();
    expect(countSignedIn(members, stale, NOW)).toBe(0);
    const standing = standingFor(members[0], stale, NOW);
    expect(standing.signedIn).toBe(false);
    expect(standing.currentMs).toBeNull();
    expect(standing.totalMs).toBe(FORGOTTEN_CREDIT_MS);
  });

  it("caps member totals, so one forgotten visit cannot swamp the leaderboard", () => {
    const s = [
      session("s1", "m1", "2026-08-01T22:00:00.000Z", "2026-08-02T01:00:00.000Z"),
      session("s2", "m1", "2026-08-05T21:00:00.000Z", "2026-08-09T18:00:00.000Z"),
    ];
    expect(totalMsFor(s, "m1", NOW)).toBe(3 * HOUR + FORGOTTEN_CREDIT_MS);
  });

  it("ends a forgotten visit at its credited length, not days later", () => {
    const s = session("s1", "m1", "2026-08-10T21:00:00.000Z", "2026-08-14T18:00:00.000Z");
    expect(sessionEnd(s, NOW)).toBe(Date.parse("2026-08-10T23:00:00.000Z"));
  });

  it("credits the long-stay members three hours instead of two", () => {
    for (const id of LONG_STAY_MEMBER_IDS) {
      const s = session("s1", id, "2026-08-10T21:00:00.000Z", "2026-08-14T18:00:00.000Z");
      expect(sessionMs(s, NOW)).toBe(3 * HOUR);
      expect(forgottenCreditMs(id)).toBe(LONG_STAY_CREDIT_MS);
    }
    expect(LONG_STAY_MEMBER_IDS.size).toBe(4);
    expect(forgottenCreditMs("m1")).toBe(2 * HOUR);
  });
});
