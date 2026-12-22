import { strFromU8, unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { workshopIsOpen, upcomingWorkshops } from "@/content/club/community";
import { signupEmail } from "./email";
import { allowSignup } from "./rateLimit";
import { checkSignupsPasscode, signupsCookie, verifySignupsCookie } from "./session";
import { calgaryTime, signupsWorkbook } from "./sheet";
import { parseSignup, validateSignup, type Signup } from "./signup";
import { findTarget } from "./target";
import { buildXlsx, columnName } from "./xlsx";

const store = vi.hoisted(() => ({
  listSignups: vi.fn(),
  markEmailed: vi.fn(),
  isStoreConfigured: () => true,
}));
vi.mock("./store", () => store);
const { deliverSignup, signupsAreConfigured } = await import("./deliver");

const signup: Signup = {
  id: "11111111-1111-4111-8111-111111111111",
  createdAt: "2027-01-10T01:30:00.000Z",
  status: "new",
  emailedAt: null,
  kind: "program",
  slug: "vex-iq-foundation",
  studentFirst: "Sam",
  studentLast: "Example",
  studentGrade: "Grade 4",
  guardianName: "Alex Example",
  guardianEmail: "alex@example.com",
  guardianPhone: "(403) 555-0100",
  notes: "",
};

describe("sign-up rules", () => {
  it("accepts a complete sign-up and trims it", () => {
    const parsed = parseSignup({ ...signup, studentFirst: "  Sam " });
    expect(parsed?.studentFirst).toBe("Sam");
    expect(validateSignup(parsed!)).toEqual({});
  });

  it("drops fields it does not know, so a caller cannot set its own status", () => {
    expect(parseSignup(signup)).not.toHaveProperty("status");
  });

  it("refuses bodies that are not sign-ups", () => {
    for (const body of [null, "x", {}, { ...signup, kind: "event" }, { ...signup, notes: 4 }]) {
      expect(parseSignup(body)).toBeNull();
    }
  });

  it("names every missing field", () => {
    const empty = parseSignup({ kind: "program", slug: "vex-iq-foundation" })!;
    expect(Object.keys(validateSignup(empty)).sort()).toEqual([
      "guardianEmail", "guardianName", "guardianPhone", "studentFirst", "studentGrade", "studentLast",
    ]);
  });

  it("refuses a bad email, a short phone number and overlong text", () => {
    expect(validateSignup({ ...signup, guardianEmail: "a@b.ca, c@d.ca" }).guardianEmail).toBeTruthy();
    expect(validateSignup({ ...signup, guardianPhone: "555-0100" }).guardianPhone).toBeTruthy();
    expect(validateSignup({ ...signup, studentFirst: "x".repeat(201) }).studentFirst).toBeTruthy();
    expect(validateSignup({ ...signup, notes: "x".repeat(1001) }).notes).toBeTruthy();
  });

  it("knows the programs and refuses anything else", () => {
    expect(findTarget("program", "vex-iq-foundation")?.open).toBe(true);
    expect(findTarget("program", "nope")).toBeNull();
    expect(findTarget("workshop", "vex-iq-foundation")).toBeNull();
  });
});

describe("workshops", () => {
  const start = "2027-02-06T13:00:00-06:00";
  it("closes at the start, and stays closed without a date", () => {
    expect(workshopIsOpen({ startsAt: start }, Date.parse(start) - 1)).toBe(true);
    expect(workshopIsOpen({ startsAt: start }, Date.parse(start))).toBe(false);
    expect(workshopIsOpen({ startsAt: "" })).toBe(false);
  });

  it("lists only unique slugs and readable dates", () => {
    expect(new Set(upcomingWorkshops.map((w) => w.slug)).size).toBe(upcomingWorkshops.length);
    for (const w of upcomingWorkshops) {
      if (w.startsAt) expect(w.startsAt).toMatch(/T\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
    }
  });
});

describe("the Excel file", () => {
  const sheetOf = (file: Uint8Array) => strFromU8(unzipSync(file)["xl/worksheets/sheet1.xml"]);

  it("lists everyone, two children from one family included", () => {
    const { filename, content } = signupsWorkbook("program", signup.slug, [
      signup,
      { ...signup, studentFirst: "Robin" },
    ]);
    const sheet = sheetOf(content);
    expect(filename).toBe("vex-iq-foundation-signups.xlsx");
    expect(sheet.match(/<row /g)).toHaveLength(3);
    expect(sheet).toContain("Sam");
    expect(sheet).toContain("Robin");
  });

  it("keeps hostile text as text", () => {
    const sheet = sheetOf(buildXlsx("x", [{ title: "A", width: 9 }], [['=1+1<b>&"\u0000\u0007😀']]));
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain("=1+1&lt;b&gt;&amp;&quot;😀</t>");
  });

  it("names columns past Z", () => {
    expect([0, 25, 26, 52].map(columnName)).toEqual(["A", "Z", "AA", "BA"]);
  });

  it("shows Calgary time", () => {
    expect(calgaryTime("2026-07-01T18:30:00Z")).toBe("2026-07-01 12:30");
  });
});

describe("telling the club", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("SIGNUPS_FROM_EMAIL", "signups@example.com");
    vi.spyOn(console, "error").mockImplementation(() => {});
    store.listSignups.mockResolvedValue([signup]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("writes only to the club, with replies going to the parent", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    await deliverSignup(signup);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.to).toEqual(["admin@vexkan.ca"]);
    expect(body.reply_to).toBe("alex@example.com");
    expect(body.attachments).toBeUndefined();
    expect(store.markEmailed).toHaveBeenCalledWith(signup.id);
  });

  it("attaches the list for a workshop", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    await deliverSignup({ ...signup, kind: "workshop", slug: "library-day" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.attachments[0].filename).toBe("library-day-signups.xlsx");
    expect(Buffer.from(body.attachments[0].content, "base64").subarray(0, 2).toString()).toBe("PK");
  });

  it("leaves a failed email unmarked instead of throwing", async () => {
    fetchMock.mockResolvedValue(new Response("no", { status: 500 }));
    await expect(deliverSignup(signup)).resolves.toBeUndefined();
    expect(store.markEmailed).not.toHaveBeenCalled();
  });

  it("is off until email is set up", () => {
    expect(signupsAreConfigured()).toBe(true);
    vi.stubEnv("RESEND_API_KEY", "");
    expect(signupsAreConfigured()).toBe(false);
  });

  it("keeps the subject on one line", () => {
    expect(signupEmail({ ...signup, studentFirst: "Sam\nBcc: x" }, "Class").subject).not.toContain("\n");
  });
});

describe("the gates", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lets a crowd through but not a script", () => {
    for (let i = 0; i < 30; i++) expect(allowSignup("a", 1000)).toBe(true);
    expect(allowSignup("a", 1000)).toBe(false);
    expect(allowSignup("b", 1000)).toBe(true);
    expect(allowSignup("a", 1000 + 600_000)).toBe(true);
  });

  it("stays locked with no passcode set", () => {
    vi.stubEnv("SIGNUPS_ADMIN_PASSCODE", "");
    expect(checkSignupsPasscode("")).toBe(false);
    expect(verifySignupsCookie(signupsCookie().value)).toBe(false);
  });

  it("accepts its own cookie until it expires or the passcode changes", () => {
    vi.stubEnv("SIGNUPS_ADMIN_PASSCODE", "one");
    const { value } = signupsCookie(0);
    expect(checkSignupsPasscode("one")).toBe(true);
    expect(checkSignupsPasscode("two")).toBe(false);
    expect(verifySignupsCookie(value, 1)).toBe(true);
    expect(verifySignupsCookie(value, 13 * 3_600_000)).toBe(false);
    vi.stubEnv("SIGNUPS_ADMIN_PASSCODE", "two");
    expect(verifySignupsCookie(value, 1)).toBe(false);
  });
});
