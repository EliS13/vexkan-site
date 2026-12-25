import { tokenize } from "@/content/guidance";
import type { SheetLetter } from "./worksheets";

/**
 * What the helper at /guide/ask says about the book.
 *
 * A chapter is only named where its intro mentions the subject. For the rest
 * (pneumatics, launchers) the card offers a worksheet and the book in general,
 * because sending someone to buy a chapter that isn't about their problem is a
 * good way to lose their trust.
 */
export interface BookPointer {
  sheets: SheetLetter[];
  chapterId?: string;
}

/** By the id of each answer in src/content/guidance.ts. */
const FOR_GUIDANCE: Record<string, BookPointer> = {
  drivetrain: { sheets: ["D"], chapterId: "chapter-7" },
  intake: { sheets: ["C", "D"], chapterId: "chapter-7" },
  pto: { sheets: ["D"], chapterId: "chapter-4" },
  pneumatics: { sheets: ["G"] },
  notebook: { sheets: ["J"], chapterId: "notebooks-and-interviews" },
  manual: { sheets: ["A"], chapterId: "chapter-1" },
  brainstorm: { sheets: ["K", "A"], chapterId: "chapter-1" },
  combining: { sheets: ["K", "D"], chapterId: "chapter-4" },
  lifts: { sheets: ["K", "D"], chapterId: "chapter-4" },
  launcher: { sheets: ["K", "D"] },
  scouting: { sheets: ["L", "G", "M"], chapterId: "chapter-9" },
  team: { sheets: ["I"], chapterId: "chapter-8" },
};

export function bookFor(guidanceId: string): BookPointer {
  return FOR_GUIDANCE[guidanceId] ?? { sheets: ["A"] };
}

export interface BookTopic extends BookPointer {
  id: string;
  title: string;
  /** Matched against the start of each word, so "jam" also catches "jammed". */
  keywords: string[];
}

/** Questions the older answers don't cover but a worksheet does. */
export const BOOK_TOPICS: BookTopic[] = [
  {
    id: "auto",
    title: "Autonomous that misses",
    keywords: ["auto", "drift", "miss", "turn", "imu", "gyro", "pid", "odom", "sensor", "program", "code", "coding"],
    sheets: ["E"],
    chapterId: "chapter-6",
  },
  {
    id: "jam",
    title: "Jams",
    keywords: ["jam", "stuck", "wedge", "clog", "block"],
    sheets: ["C"],
    chapterId: "chapter-7",
  },
  {
    id: "rebuild",
    title: "Fix it or rebuild it",
    keywords: ["rebuild", "redesign", "restart", "replace", "scrap"],
    sheets: ["B"],
    chapterId: "chapter-2",
  },
  {
    id: "worlds",
    title: "Going to Worlds",
    keywords: ["world", "hotel", "travel", "trip", "flight", "championship"],
    sheets: ["H"],
    chapterId: "going-to-worlds",
  },
  {
    id: "pit",
    title: "The pit and the queue",
    keywords: ["pit", "battery", "batteries", "queue", "checklist", "pack", "inspection"],
    sheets: ["G"],
    chapterId: "chapter-9",
  },
  {
    id: "choosing",
    title: "Choosing between ideas",
    keywords: ["agree", "argu", "choos", "choice", "decid", "idea", "option"],
    sheets: ["K"],
    chapterId: "chapter-1",
  },
  {
    id: "partner",
    title: "Alliance partners",
    keywords: ["partner", "alliance", "opponent"],
    sheets: ["L", "G"],
    chapterId: "chapter-9",
  },
  {
    id: "debrief",
    title: "After a tournament",
    keywords: ["debrief", "after", "lost", "lose", "learn", "tournament"],
    sheets: ["M"],
    chapterId: "chapter-9",
  },
  {
    id: "meetings",
    title: "Running a meeting",
    keywords: ["meeting", "agenda", "organiz", "organis"],
    sheets: ["I"],
    chapterId: "chapter-8",
  },
  {
    id: "drivers",
    title: "Choosing drivers",
    keywords: ["driver", "driving", "practice", "practise", "handoff"],
    sheets: ["F"],
    chapterId: "chapter-4",
  },
  {
    id: "interview",
    title: "Team interviews",
    keywords: ["interview", "judge", "present"],
    sheets: ["J"],
    chapterId: "notebooks-and-interviews",
  },
  {
    id: "newcomers",
    title: "New teammates",
    keywords: ["teammate", "beginner", "newcomer", "friend", "recruit", "join", "cost"],
    sheets: ["I"],
    chapterId: "chapter-8",
  },
  {
    id: "moving-up",
    title: "Moving to V5RC",
    keywords: ["v5", "switching", "moving", "metal"],
    sheets: ["A"],
    chapterId: "chapter-5",
  },
  {
    id: "testing",
    title: "Testing two versions",
    keywords: ["test", "compar", "version", "consisten", "reliab", "trust"],
    sheets: ["D", "E"],
    chapterId: "chapter-6",
  },
  /* Last, so a more exact topic wins a tie. */
  {
    id: "trouble",
    title: "Something stopped working",
    keywords: ["broke", "break", "fail", "dead", "stop", "work", "wrong", "fix", "problem", "troubleshoot", "move"],
    sheets: ["C"],
    chapterId: "opening",
  },
];

export function matchBook(query: string): BookTopic | null {
  const tokens = tokenize(query);
  let best: { topic: BookTopic; score: number } | null = null;
  for (const topic of BOOK_TOPICS) {
    const score = tokens.filter((t) => topic.keywords.some((k) => t.startsWith(k))).length;
    if (score > (best?.score ?? 0)) best = { topic, score };
  }
  return best?.topic ?? null;
}
