import { CHAPTERS } from "@/content/book/chapters";
import { SHEETS, sheetHref } from "@/content/book/worksheets";
import { tools } from "@/content/tools";

/**
 * Turns the AI's plain text into something to show.
 *
 * Links are made here, from the site's own lists: "Worksheet C" becomes a link
 * because the site has a Worksheet C. The AI never supplies an address, so it
 * can't send a student anywhere else.
 */
export interface Piece {
  text: string;
  bold?: boolean;
  href?: string;
}

export interface AnswerBlock {
  kind: "text" | "numbers" | "dots";
  /** Paragraph lines, or one entry for each item in a list. */
  items: Piece[][];
  /** The number a list starts at, when something interrupted it. */
  start?: number;
}

/** The exact words the coach is told to use for each thing it can point to. */
export const POINTERS: { say: string; href: string }[] = [
  ...SHEETS.map((s) => ({ say: `Worksheet ${s.letter}`, href: sheetHref(s) })),
  ...CHAPTERS.map((c) => ({ say: c.number ? `Chapter ${c.number}` : c.title, href: `/guide#${c.id}` })),
  ...tools.map((t) => ({ say: t.title, href: t.href })),
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const POINTER = new RegExp(`(${POINTERS.map((p) => escape(p.say)).join("|")})(?![\\w])`, "g");

function pieces(line: string): Piece[] {
  return line.split(/(\*\*[^*]+\*\*)/).flatMap((part) => {
    const bold = /^\*\*[^*]+\*\*$/.test(part);
    const text = bold ? part.slice(2, -2) : part;
    return text
      .split(POINTER)
      .filter(Boolean)
      .map((t): Piece => {
        const href = POINTERS.find((p) => p.say === t)?.href;
        return { text: t, ...(bold && { bold }), ...(href && { href }) };
      });
  });
}

export function parseAnswer(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  let gap = false;

  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^#{1,6}\s+/, "");
    if (!line) {
      gap = true;
      continue;
    }
    const number = /^(\d{1,2})[.)]\s+(.*)$/.exec(line);
    const dot = /^[-*•]\s+(.*)$/.exec(line);
    const kind = number ? "numbers" : dot ? "dots" : "text";

    let block = blocks.at(-1);
    /* A gap ends a paragraph, but lists often have gaps between their items. */
    if (!block || block.kind !== kind || (gap && kind === "text")) {
      block = { kind, items: [] };
      if (number && number[1] !== "1") block.start = Number(number[1]);
      blocks.push(block);
    }
    block.items.push(pieces(number?.[2] ?? dot?.[1] ?? line));
    gap = false;
  }
  return blocks;
}
