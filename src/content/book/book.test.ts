import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buyLink, WORKSHEETS_PDF } from "./book";
import { CHAPTERS, chaptersForSheet, getChapter } from "./chapters";
import { bookFor, matchBook, BOOK_TOPICS } from "./helper";
import { BOOK_LINKS, siteName } from "./links";
import { SHEETS, getSheet, getTable, rowLabel, sheetByLetter, whenToUse } from "./worksheets";
import { WORDS, searchWords } from "./words";
import { GUIDANCE, matchGuidance } from "@/content/guidance";
import { tools } from "@/content/tools";

describe("the buy link", () => {
  it.each(["", "   ", "coming soon", "javascript:alert(1)", "http://shop.example/book"])(
    "says coming soon for %j",
    (raw) => expect(buyLink(raw)).toBeNull()
  );
  it("accepts an https address, spaces and all", () => {
    expect(buyLink(" https://shop.example/book ")).toBe("https://shop.example/book");
  });
});

describe("worksheets", () => {
  it("has A to M, once each, with their own addresses", () => {
    expect(SHEETS.map((s) => s.letter).join("")).toBe("ABCDEFGHIJKLM");
    expect(new Set(SHEETS.map((s) => s.slug)).size).toBe(13);
    for (const s of SHEETS) {
      expect(s.slug).toMatch(/^[a-z0-9-]+$/);
      expect(getSheet(s.slug)).toBe(s);
    }
  });

  it("sends you on to the sheet that comes next", () => {
    const next = SHEETS.flatMap((s) => (s.next ? [`${s.letter}${s.next.letter}`] : []));
    expect(next).toEqual(["DJ", "EJ", "GM", "KD"]);
  });

  it("keeps the print-all file where the button looks for it", () => {
    expect(readFileSync(`public/${WORKSHEETS_PDF}`).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("names every row for people who can't see the table", () => {
    const names = (letter: "D" | "F" | "K" | "C", id: string) => {
      const table = getTable(sheetByLetter(letter), id)!;
      return table.rows.map((_, r) => rowLabel(table, r));
    };
    expect(names("D", "runs")).toEqual(["Run 1", "Run 2", "Run 3", "Run 4", "Run 5", "Average"]);
    expect(names("F", "drivers")[1]).toBe("Driver 2");
    expect(names("K", "scores").slice(-2)).toEqual(["Something else", "Total"]);
    expect(names("C", "symptoms")[0]).toBe("Won’t move");
  });

  it("gives every table row one cell per heading", () => {
    for (const s of SHEETS)
      for (const b of s.blocks)
        if (b.kind === "table") {
          expect(b.widths).toHaveLength(b.head.length);
          if (b.phone) expect(b.phone, `${s.letter} ${b.id}`).toHaveLength(b.head.length);
          for (const r of b.rows) expect(r).toHaveLength(b.head.length);
        }
  });

  it("says when to use a sheet", () => {
    expect(whenToUse(sheetByLetter("A"))).toBe("Use this when you’re choosing the first job for a new robot.");
  });
});

describe("chapters", () => {
  it("lists the opening, nine chapters and two extra sections", () => {
    expect(CHAPTERS).toHaveLength(12);
    expect(CHAPTERS.flatMap((c) => (c.number ? [c.number] : []))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("points every worksheet back at a chapter", () => {
    for (const s of SHEETS) expect(chaptersForSheet(s.letter).length, s.letter).toBeGreaterThan(0);
  });
});

describe("links and words", () => {
  it("keeps every link once, all https", () => {
    expect(BOOK_LINKS).toHaveLength(29);
    expect(new Set(BOOK_LINKS.map((l) => l.url)).size).toBe(29);
    for (const l of BOOK_LINKS) expect(l.url.startsWith("https://")).toBe(true);
    expect(siteName("https://www.vexworlds.com/")).toBe("vexworlds.com");
  });

  it("finds words by name or meaning, best match first", () => {
    expect(searchWords("")).toHaveLength(WORDS.length);
    expect(searchWords("pto")[0].word).toBe("PTO");
    expect(searchWords("  Torque ")[0].word).toBe("Torque");
    expect(searchWords("motor's").map((w) => w.word)).toEqual(["Differential"]);
    expect(searchWords("banana")).toEqual([]);
  });
});

describe("the helper", () => {
  it("has a book card for every topic it can answer", () => {
    for (const g of GUIDANCE) {
      const b = bookFor(g.id);
      expect(b.sheets.length, g.id).toBeGreaterThan(0);
      if (b.chapterId) expect(getChapter(b.chapterId), g.id).toBeDefined();
    }
    for (const t of BOOK_TOPICS) if (t.chapterId) expect(getChapter(t.chapterId), t.id).toBeDefined();
  });

  it.each([
    ["our auto keeps missing", "E"],
    ["why does our robot jam", "C"],
    ["the robot drifts in autonomous", "E"],
    ["should we rebuild our robot", "B"],
    ["how do we plan a trip to worlds", "H"],
    ["what goes on our pit checklist", "G"],
    ["who should be the driver", "F"],
    ["how do we get ready for the interview", "J"],
    ["our robot stopped working", "C"],
    ["we can't agree on a design idea", "K"],
    ["how do we find an alliance partner", "L"],
    ["what should we do after a tournament", "M"],
    ["what do we write down at a team meeting", "I"],
    ["how do we compare two versions", "D"],
  ])("sends %j to a worksheet", (q, letter) => {
    const g = matchGuidance(q);
    const b = g ? bookFor(g.id) : matchBook(q);
    expect(b?.sheets).toContain(letter);
  });

  it("admits when nothing fits", () => {
    expect(matchBook("what is for lunch")).toBeNull();
    expect(matchBook("")).toBeNull();
  });
});

describe("tools", () => {
  it("only point at real worksheets", () => {
    for (const t of tools) {
      expect(t.sheets.length, t.id).toBeGreaterThan(0);
      for (const l of t.sheets) expect(sheetByLetter(l), l).toBeDefined();
    }
  });
});
