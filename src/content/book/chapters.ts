import type { SheetLetter } from "./worksheets";

export interface Chapter {
  id: string;
  /** Printed chapter number. The opening and the two extra sections have none. */
  number?: number;
  title: string;
  intro: string;
  sheets: SheetLetter[];
}

/**
 * Intros only. The chapters themselves are not on this site and must not be
 * pasted in here: the full story is in the book.
 */
export const CHAPTERS: Chapter[] = [
  {
    id: "opening",
    title: "The Day Our Robot Started Doing the Unexpected",
    intro:
      "Our robot worked in the morning. Then, with the same program and the same starting spot, it started missing. What do you check first?",
    sheets: [],
  },
  {
    id: "chapter-1",
    number: 1,
    title: "Before You Build, Figure Out What Matters",
    intro:
      "The highest-scoring job isn’t always the best first job. Learn how to pick one your robot can do again and again.",
    sheets: ["A", "K"],
  },
  {
    id: "chapter-2",
    number: 2,
    title: "Your First Robot Is Just the Beginning",
    intro:
      "It worked once. Now what? How to tell if you need a small fix, a new part or a full rebuild.",
    sheets: ["B", "D"],
  },
  {
    id: "chapter-3",
    number: 3,
    title: "When Clever Designs Don’t Work",
    intro:
      "We took a clever robot to Worlds and it let us down. See what we did with the parts that still worked.",
    sheets: [],
  },
  {
    id: "chapter-4",
    number: 4,
    title: "Four Fixes for an IQ Robot",
    intro:
      "Sharing motors, helping an arm with rubber bands, teaching a robot to correct its own turn, and choosing who drives which part.",
    sheets: ["F"],
  },
  {
    id: "chapter-5",
    number: 5,
    title: "What I Wish I’d Known Before Moving to V5RC",
    intro: "Metal parts are only half of it. Now there are two robots trying to stop you.",
    sheets: [],
  },
  {
    id: "chapter-6",
    number: 6,
    title: "Can You Trust Your Robot for the Next Match?",
    intro:
      "Check the frame before the code, and learn why ten tries tell you more than your best one.",
    sheets: ["E"],
  },
  {
    id: "chapter-7",
    number: 7,
    title: "Faster Isn’t Always Better",
    intro:
      "Speed costs you torque. Find out where our intake jam really started, and how to test a full load.",
    sheets: ["C", "D"],
  },
  {
    id: "chapter-8",
    number: 8,
    title: "Build Your Team",
    intro:
      "How to start with two or three friends, give new teammates a real job, and share the work and costs fairly.",
    sheets: ["I"],
  },
  {
    id: "chapter-9",
    number: 9,
    title: "Competition Day Never Goes Exactly to Plan",
    intro:
      "Two times things went wrong under pressure, and what to say to your alliance partner before a match.",
    sheets: ["C", "G", "L", "M"],
  },
  {
    id: "notebooks-and-interviews",
    title: "Engineering Notebooks & Team Interviews",
    intro:
      "Judges want to hear what you tried and what you learned. How to get ready without memorizing a script.",
    sheets: ["J"],
  },
  {
    id: "going-to-worlds",
    title: "Going to Worlds",
    intro: "Hotels, practice fields, meals and planning, for students and families.",
    sheets: ["H"],
  },
];

export function getChapter(id: string): Chapter | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

export function chaptersForSheet(letter: SheetLetter): Chapter[] {
  return CHAPTERS.filter((c) => c.sheets.includes(letter));
}

/** "Chapter 7, Faster Isn’t Always Better", for use in a sentence or a link. */
export function chapterName(c: Chapter): string {
  if (c.number) return `Chapter ${c.number}, ${c.title}`;
  return c.id === "opening" ? `The opening, ${c.title}` : c.title;
}
