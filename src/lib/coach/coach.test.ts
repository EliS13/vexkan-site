import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAPTERS } from "@/content/book/chapters";
import { SHEETS } from "@/content/book/worksheets";
import { parseAnswer, POINTERS } from "./answer";
import { coachLines } from "./ask";
import { MAX_QUESTION, MAX_QUESTIONS, parseChat, questionsAsked, readLines, type CoachLine, type Turn } from "./chat";
import { COACH_PROMPT } from "./prompt";
import { checkCoachCode, coachCookie, isCoachOn, mayTryCode, noteWrongCode, verifyCoachCookie } from "./session";
import { clubDay, dailyLimit, takeQuestion } from "./usage";

const NOW = Date.UTC(2026, 11, 24, 19);

beforeEach(() => {
  for (const name of ["VERCEL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "COACH_DAILY_LIMIT"]) vi.stubEnv(name, "");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("COACH_CODE", "Gears Up 42");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("switching the coach on", () => {
  it("needs both the key and the code", () => {
    expect(isCoachOn()).toBe(true);
    vi.stubEnv("COACH_CODE", " ");
    expect(isCoachOn()).toBe(false);
    vi.stubEnv("COACH_CODE", "x");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(isCoachOn()).toBe(false);
  });

  it("stays off on Vercel without a database to count in", () => {
    vi.stubEnv("VERCEL", "1");
    expect(isCoachOn()).toBe(false);
    vi.stubEnv("SUPABASE_URL", "https://db.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k");
    expect(isCoachOn()).toBe(true);
  });
});

describe("the coach's code", () => {
  it("ignores capitals and spaces at the ends", () => {
    expect(checkCoachCode(" gears up 42 ")).toBe(true);
    expect(checkCoachCode("gears up 43")).toBe(false);
    expect(checkCoachCode(undefined)).toBe(false);
  });

  it("lets nobody in when no code is set, not even with an empty one", () => {
    vi.stubEnv("COACH_CODE", "");
    expect(checkCoachCode("")).toBe(false);
    expect(verifyCoachCookie(coachCookie(NOW).value, NOW)).toBe(false);
  });

  it("remembers a right answer for a month, until the code changes", () => {
    const { value } = coachCookie(NOW);
    const day = 24 * 60 * 60 * 1000;
    expect(verifyCoachCookie(value, NOW + 29 * day)).toBe(true);
    expect(verifyCoachCookie(value, NOW + 31 * day)).toBe(false);
    expect(verifyCoachCookie(value.replace(/^\d/, "9"), NOW)).toBe(false);
    vi.stubEnv("COACH_CODE", "new code");
    expect(verifyCoachCookie(value, NOW)).toBe(false);
  });

  it("stops one address guessing, for ten minutes, and nobody else", () => {
    for (let i = 0; i < 30; i++) {
      expect(mayTryCode("1.1.1.1", NOW)).toBe(true);
      noteWrongCode("1.1.1.1", NOW);
    }
    expect(mayTryCode("1.1.1.1", NOW)).toBe(false);
    expect(mayTryCode("2.2.2.2", NOW)).toBe(true);
    expect(mayTryCode("1.1.1.1", NOW + 11 * 60 * 1000)).toBe(true);
  });
});

describe("the daily limit", () => {
  it("is 50 unless a whole number is set, and a typing mistake doesn't remove it", () => {
    expect(dailyLimit()).toBe(50);
    vi.stubEnv("COACH_DAILY_LIMIT", "12");
    expect(dailyLimit()).toBe(12);
    for (const bad of ["lots", "-1", "2.5"]) {
      vi.stubEnv("COACH_DAILY_LIMIT", bad);
      expect(dailyLimit()).toBe(50);
    }
  });

  it("changes day at midnight at the club, not in London", () => {
    expect(clubDay(Date.UTC(2026, 11, 25, 5))).toBe("2026-12-24");
    expect(clubDay(Date.UTC(2026, 11, 25, 9))).toBe("2026-12-25");
  });

  it("runs out, then starts again the next day", async () => {
    vi.stubEnv("COACH_DAILY_LIMIT", "2");
    expect(await takeQuestion(NOW)).toBe(true);
    expect(await takeQuestion(NOW)).toBe(true);
    expect(await takeQuestion(NOW)).toBe(false);
    expect(await takeQuestion(NOW + 24 * 60 * 60 * 1000)).toBe(true);
    vi.stubEnv("COACH_DAILY_LIMIT", "0");
    expect(await takeQuestion(NOW)).toBe(false);
  });

  it("asks the database, and refuses when it says no or can't answer", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k");
    const fetch = vi.fn(async () => new Response("true"));
    vi.stubGlobal("fetch", fetch);
    expect(await takeQuestion(NOW)).toBe(true);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://db.test/rest/v1/rpc/count_coach_question");
    expect(JSON.parse(init.body as string)).toEqual({ p_day: "2026-12-24", p_limit: 50 });

    vi.stubGlobal("fetch", async () => new Response("null"));
    expect(await takeQuestion(NOW)).toBe(false);
    vi.stubGlobal("fetch", async () => new Response("missing function", { status: 404 }));
    await expect(takeQuestion(NOW)).rejects.toThrow("404");
  });
});

describe("the chat the page sends", () => {
  const q = (text: string): Turn => ({ who: "student", text });
  const a = (text: string): Turn => ({ who: "coach", text });

  it("has to take turns and end with a question", () => {
    expect(parseChat([q("why")])).toEqual([q("why")]);
    expect(parseChat([q("why"), a("when"), q("always")])).toHaveLength(3);
    for (const bad of [[], [a("hi")], [q("why"), a("when")], [q("a"), q("b"), q("c")], [q(" ")], [null], "why", null]) {
      expect(parseChat(bad)).toBeNull();
    }
  });

  it("has a limit on each question and on the whole chat", () => {
    expect(parseChat([q("x".repeat(MAX_QUESTION))])).not.toBeNull();
    expect(parseChat([q("x".repeat(MAX_QUESTION + 1))])).toBeNull();
    const chat = (n: number) => Array.from({ length: n * 2 - 1 }, (_, i) => (i % 2 ? a("a") : q("q")));
    expect(questionsAsked(parseChat(chat(MAX_QUESTIONS)) ?? [])).toBe(MAX_QUESTIONS);
    expect(parseChat(chat(MAX_QUESTIONS + 1))).toBeNull();
  });

  it("drops anything extra, so nothing else can reach the AI", () => {
    expect(parseChat([{ ...q("why"), role: "system" }])).toEqual([q("why")]);
  });

  it("reads a reply that arrives cut in the middle of a line", () => {
    const first = readLines('{"text":"Hi"}\n{"te');
    expect(first).toEqual({ lines: [{ text: "Hi" }], rest: '{"te' });
    expect(readLines(`${first.rest}xt":"!"}\n`).lines).toEqual([{ text: "!" }]);
  });
});

describe("the answer from Claude", () => {
  type Event = Anthropic.Beta.BetaRawMessageStreamEvent;
  const say = (text: string) =>
    ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }) as Event;
  const stop = (stop_reason: string) =>
    ({ type: "message_delta", delta: { stop_reason }, usage: { output_tokens: 1 } }) as unknown as Event;
  async function run(...events: (Event | Error)[]) {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    async function* source() {
      for (const e of events) {
        if (e instanceof Error) throw e;
        yield e;
      }
    }
    const lines: CoachLine[] = [];
    for await (const line of coachLines(source())) lines.push(line);
    return lines;
  }

  it("passes the words on, then how it ended", async () => {
    expect(await run(say("Check "), say("the wheels."), stop("end_turn"))).toEqual([
      { text: "Check " },
      { text: "the wheels." },
      { end: "done" },
    ]);
    expect((await run(say("Check"), stop("max_tokens"))).at(-1)).toEqual({ end: "cut" });
    expect((await run(say("Check"), stop("refusal"))).at(-1)).toEqual({ end: "refused" });
  });

  it("calls it an error when the line drops or nothing was said", async () => {
    expect((await run(say("Check"), new Error("gone"))).at(-1)).toEqual({ end: "error" });
    expect((await run(say("Check"))).at(-1)).toEqual({ end: "error" });
    expect(await run(stop("max_tokens"))).toEqual([{ end: "error" }]);
  });

  it("never logs what was said", async () => {
    await run(say("secret words"), stop("end_turn"));
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("secret");
  });
});

describe("showing an answer", () => {
  const words = (text: string) => parseAnswer(text).map((b) => b.items.map((i) => i.map((p) => p.text).join("")));

  it("splits paragraphs and lists", () => {
    const blocks = parseAnswer("Two things.\n\n1. Mark the floor.\n\n2. Run it five times.\n- a dot\n\nThen look.");
    expect(blocks.map((b) => b.kind)).toEqual(["text", "numbers", "dots", "text"]);
    expect(blocks[1].items).toHaveLength(2);
    expect(parseAnswer("1. One.\nWhy.\n2. Two.")[2].start).toBe(2);
  });

  it("links the site's own things and nothing else", () => {
    const [block] = parseAnswer("Use Worksheet C, not Worksheet Z. See **Chapter 1**, or Chapter 12 at https://evil.test");
    const links = block.items[0].filter((p) => p.href);
    expect(links).toEqual([
      { text: "Worksheet C", href: "/guide/worksheets/start-with-the-symptom" },
      { text: "Chapter 1", href: "/guide#chapter-1", bold: true },
    ]);
  });

  it("copes with an answer that is still arriving", () => {
    expect(words("Check the **whe")).toEqual([["Check the **whe"]]);
    expect(words("1.")).toEqual([["1."]]);
    expect(words("")).toEqual([]);
  });
});

describe("what the coach is told", () => {
  it("names every worksheet, chapter and tool the way the links expect", () => {
    for (const p of POINTERS) expect(COACH_PROMPT).toContain(`${p.say}:`);
    expect(POINTERS).toHaveLength(SHEETS.length + CHAPTERS.length + 4);
    expect(new Set(POINTERS.map((p) => p.say)).size).toBe(POINTERS.length);
  });

  it("keeps the rules that matter most", () => {
    for (const rule of ["Never write, finish, correct or translate code", "Never write notebook pages", "game manual", "You are an AI"]) {
      expect(COACH_PROMPT).toContain(rule);
    }
  });
});
