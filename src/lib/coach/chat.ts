/** What a chat with the AI coach is, and how big it may get. Shared by the page and the server. */

export interface Turn {
  who: "student" | "coach";
  text: string;
}

export const MAX_QUESTION = 1500;
export const MAX_QUESTIONS = 20;
/** Longer than any answer the server lets the AI give, so a real one always fits. */
const MAX_ANSWER = 30_000;

/** One line of the server's reply. `end` says how the answer finished. */
export type CoachLine = { text: string } | { end: "done" | "cut" | "refused" | "error" };

export function questionsAsked(turns: Turn[]): number {
  return turns.filter((t) => t.who === "student").length;
}

/** The turns, if they are a chat that ends with a question. Null for anything else. */
export function parseChat(value: unknown): Turn[] | null {
  if (!Array.isArray(value) || value.length % 2 === 0 || value.length > MAX_QUESTIONS * 2 - 1) return null;
  const turns: Turn[] = [];
  for (const [i, item] of value.entries()) {
    const who = i % 2 === 0 ? "student" : "coach";
    const text = (item as Partial<Turn> | null)?.text;
    if ((item as Partial<Turn> | null)?.who !== who || typeof text !== "string" || !text.trim()) return null;
    if (text.length > (who === "student" ? MAX_QUESTION : MAX_ANSWER)) return null;
    turns.push({ who, text });
  }
  return turns;
}

/** Splits a reply that arrives in pieces into whole lines, keeping the unfinished end for next time. */
export function readLines(buffer: string): { lines: CoachLine[]; rest: string } {
  const parts = buffer.split("\n");
  const rest = parts.pop() ?? "";
  return { lines: parts.filter(Boolean).map((p) => JSON.parse(p) as CoachLine), rest };
}
