/**
 * The book's thirteen worksheets, as data.
 *
 * The wording matches the printed book exactly, so a reader holding the page
 * finds the same sheet here. Block ids and row order are how saved answers find
 * their boxes: renaming an id, or moving a row, loses what people have typed.
 */

export type SheetLetter =
  | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L" | "M";

/** A string is printed text. Everything else is filled in, or worked out. */
export type Cell =
  | string
  /** A writing box, after a printed lead such as "1." when there is one. `short` is for narrow columns. */
  | { kind: "text"; lead?: string; short?: boolean }
  | { kind: "check"; label?: string }
  /** One number or time. With `max`, a rating from 1 up to it. */
  | { kind: "number"; max?: number }
  /** Two answers in one cell, such as a time and a score. Each gets its own average. */
  | { kind: "pair"; names: readonly [string, string] }
  /** Worked out from other cells in the same row. */
  | { kind: "calc"; op: "average" | "worst"; columns: readonly number[] }
  /** Worked out from the cells above it in the same column. */
  | { kind: "calc"; op: "columnAverage" | "columnPasses" | "columnTotal" };

export interface TableBlock {
  kind: "table";
  id: string;
  head: string[];
  /** Relative column widths, on a wide screen and on paper. */
  widths: number[];
  /** How many sixths of a phone's width each cell takes. A full line each when left out. */
  phone?: number[];
  rows: Cell[][];
  /** What a row is called aloud when its first cell is a number or a box. */
  rowName?: string;
  /** Ask whether higher or lower numbers are better, because times and scores are opposite. */
  asksBetter?: boolean;
}

export interface Box {
  id: string;
  label: string;
  hint?: string;
  /** Room to draw on paper, and a photo button on screen. */
  sketch?: boolean;
  /** Filled in by counting the ticks in one column of a table. */
  count?: { table: string; column: number };
}

export type Block =
  | { kind: "fields"; fields: { id: string; label: string }[] }
  | { kind: "safety"; text: string }
  | { kind: "tip"; text: string }
  /** Boxes side by side. `lines` is how much writing room the blank sheet gives them. */
  | { kind: "boxes"; lines: number; boxes: Box[] }
  | { kind: "checks"; id: string; label: string; options: string[] }
  | TableBlock;

export interface Sheet {
  letter: SheetLetter;
  slug: string;
  title: string;
  /** The book's own words, finishing "If you need to...". */
  need: string;
  /** The book's own words, finishing "Use this when...". */
  when: string;
  /** Where to go once this one is filled in. */
  next?: { letter: SheetLetter; why: string };
  blocks: Block[];
}

const text: Cell = { kind: "text" };
const short: Cell = { kind: "text", short: true };
const check: Cell = { kind: "check" };
const number: Cell = { kind: "number" };
const upTo = (max: number): Cell => ({ kind: "number", max });
const timeAndScore: Cell = { kind: "pair", names: ["Time", "Score"] };
const average: Cell = { kind: "calc", op: "columnAverage" };
const passes: Cell = { kind: "calc", op: "columnPasses" };
const total: Cell = { kind: "calc", op: "columnTotal" };

const fields = (...labels: [id: string, label: string][]): Block => ({
  kind: "fields",
  fields: labels.map(([id, label]) => ({ id, label })),
});
const boxes = (lines: number, ...list: Box[]): Block => ({ kind: "boxes", lines, boxes: list });
/** `count` rows of the same cells. */
const times = (count: number, row: Cell[]): Cell[][] => Array.from({ length: count }, () => row);
/** The same, with 1, 2, 3 printed down the first column. */
const numbered = (count: number, row: Cell[]): Cell[][] =>
  Array.from({ length: count }, (_, i) => [String(i + 1), ...row]);

export const SHEETS: Sheet[] = [
  {
    letter: "A",
    slug: "design-brief",
    title: "Design Brief",
    need: "Choose the first scoring job",
    when: "you’re choosing the first job for a new robot",
    blocks: [
      fields(["team", "Team"], ["game", "Game"], ["manual", "Manual version"], ["date", "Date"]),
      boxes(3, { id: "problem", label: "The problem", hint: "What does the game ask your robot to do?" }),
      {
        kind: "table",
        id: "jobs",
        head: ["Scoring job", "Points", "What the robot has to do", "How hard? (1 is easy, 6 is hard)"],
        widths: [1.5, 0.7, 2, 1.1],
        phone: [6, 2, 4, 6],
        rowName: "Job",
        rows: times(4, [text, short, text, upTo(6)]),
      },
      boxes(2, { id: "rules", label: "Rules and limits", hint: "Size, motors, parts, time left" }),
      boxes(
        4,
        { id: "first-job", label: "Our first job, and why" },
        { id: "not-yet", label: "What we won’t try yet" }
      ),
      boxes(2, {
        id: "works-when",
        label: "We’ll know it works when…",
        hint: "Use something you can count, like 8 out of 10 tries.",
      }),
    ],
  },
  {
    letter: "B",
    slug: "fix-or-rebuild",
    title: "Fix or Rebuild?",
    need: "Decide if it’s time for a rebuild",
    when: "something keeps going wrong and time is short",
    blocks: [
      fields(["robot", "Robot or version"], ["date", "Date"], ["days", "Days until the event"]),
      boxes(
        4,
        { id: "should", label: "What should it do?" },
        { id: "instead", label: "What does it do instead?" }
      ),
      {
        kind: "table",
        id: "choices",
        head: ["Choice", "What else would change?", "Time needed", "Can we test it in time?"],
        widths: [1.4, 1.6, 0.9, 1.2],
        rows: [
          ["Keep the robot, change the match plan", text, short, text],
          ["Adjust one part", text, short, text],
          ["Try a new part off the robot", text, short, text],
          ["Rebuild the layout", text, short, text],
        ],
      },
      boxes(
        4,
        { id: "smallest-test", label: "Smallest test we can run first" },
        { id: "change-minds", label: "What result would change our minds?" }
      ),
      boxes(
        3,
        { id: "decision", label: "Our decision" },
        { id: "checker", label: "Who checks it, and by when" }
      ),
    ],
  },
  {
    letter: "C",
    slug: "start-with-the-symptom",
    title: "Start With the Symptom",
    need: "Track down a jam, a drift or a dead mechanism",
    when: "something went wrong and you don’t know why",
    blocks: [
      {
        kind: "safety",
        text: "Switch the robot off before you touch it. Keep hands clear when it runs. Ask a coach about anything under tension or air pressure.",
      },
      fields(["robot", "Robot or version"], ["date", "Date"], ["match", "Match or run"]),
      {
        kind: "table",
        id: "symptoms",
        head: ["What you see", "Check this first", "What you found"],
        widths: [1.2, 1.6, 1.4],
        rows: (
          [
            ["Won’t move", "Right program? Charged battery? Which parts still respond?"],
            ["One object never catches", "Where does it first touch the roller or guide?"],
            ["Two objects jam", "Film from the side. Which one gets stuck first?"],
            ["Drifts or misses the same spot", "Wheel rub, loose frame, sensor mount. Then the code."],
            ["Works, then fails later", "Compare early and late runs. Battery, heat or drag?"],
            ["Sensor reads wrong", "Is the mount solid? Look at the raw number."],
            ["Fails only on the event field", "Tell event staff the field, match and time. Don’t touch their field."],
          ] as const
        ).map(([label, first]): Cell[] => [{ kind: "check", label }, first, text]),
      },
      boxes(
        3,
        { id: "first-wrong", label: "First thing that goes wrong" },
        { id: "one-change", label: "The one thing we’ll change" }
      ),
      boxes(3, { id: "ran-again", label: "What happened when we ran it again" }),
    ],
  },
  {
    letter: "D",
    slug: "one-change-test-log",
    title: "One-Change Test Log",
    need: "Compare two versions",
    when: "you want to know if a change really helped",
    next: { letter: "J", why: "Put the numbers in your notebook" },
    blocks: [
      fields(["robot", "Robot or version"], ["date", "Date"], ["tester", "Who tested"]),
      boxes(
        3,
        { id: "changing", label: "What we’re changing, and why" },
        { id: "same", label: "What stays the same", hint: "Driver, start spot, battery, objects" }
      ),
      boxes(2, { id: "pass-if", label: "A run passes if…", hint: "Decide this before you start." }),
      {
        kind: "table",
        id: "runs",
        head: [
          "Run",
          "A: before (time and score)",
          "Pass?",
          "B: after (time and score)",
          "Pass?",
          "First thing that went wrong",
        ],
        widths: [0.7, 1.5, 0.6, 1.5, 0.6, 1.7],
        phone: [6, 4, 2, 4, 2, 6],
        rowName: "Run",
        rows: [
          ...numbered(5, [timeAndScore, check, timeAndScore, check, text]),
          ["Average", average, passes, average, passes, ""],
        ],
      },
      boxes(
        3,
        { id: "tell-us", label: "What the numbers tell us" },
        { id: "dont-tell-us", label: "What they don’t tell us" }
      ),
      { kind: "checks", id: "decision", label: "Decision:", options: ["Keep it", "Change one more thing", "Go back"] },
    ],
  },
  {
    letter: "E",
    slug: "ten-run-autonomous-check",
    title: "Ten-Run Autonomous Check",
    need: "Stop judging auto by its best run",
    when: "your auto worked once and you want to know if you can trust it",
    next: { letter: "J", why: "Put the numbers in your notebook" },
    blocks: [
      fields(
        ["robot", "Robot or version"],
        ["program", "Program name"],
        ["battery", "Battery"],
        ["date", "Date"]
      ),
      {
        kind: "checks",
        id: "testing",
        label: "Testing:",
        options: ["Match auto", "Programming Skills", "One move"],
      },
      boxes(
        5,
        { id: "start", label: "Starting spot and target", hint: "Draw it.", sketch: true },
        { id: "pass-if", label: "A run passes if…" }
      ),
      {
        kind: "table",
        id: "runs",
        head: ["Run", "Pass?", "Where it ended up", "First action that went wrong"],
        widths: [0.4, 0.5, 1.6, 1.8],
        phone: [4, 2, 6, 6],
        rowName: "Run",
        rows: numbered(10, [check, text, text]),
      },
      boxes(
        3,
        { id: "passes", label: "Passes out of 10", count: { table: "runs", column: 1 } },
        { id: "pattern", label: "Pattern we see" },
        { id: "one-change", label: "One thing to change" }
      ),
    ],
  },
  {
    letter: "F",
    slug: "driver-sections",
    title: "Driver Sections",
    need: "Pick and rehearse a legal driver split",
    when: "two or three drivers need to share a run",
    blocks: [
      fields(["game", "Game"], ["robot", "Robot or version"], ["date", "Date"]),
      boxes(
        3,
        { id: "section-a", label: "Section A", hint: "Where does it start and end?" },
        { id: "section-b", label: "Section B", hint: "Where does it start and end?" }
      ),
      {
        kind: "table",
        id: "drivers",
        head: ["Driver", "A1", "A2", "A3", "Average", "Worst", "B1", "B2", "B3", "Average", "Worst"],
        widths: [1.7, 0.75, 0.75, 0.75, 0.95, 0.8, 0.75, 0.75, 0.75, 0.95, 0.8],
        phone: [6, 2, 2, 2, 3, 3, 2, 2, 2, 3, 3],
        rowName: "Driver",
        asksBetter: true,
        rows: times(4, [
          text,
          number,
          number,
          number,
          { kind: "calc", op: "average", columns: [1, 2, 3] },
          { kind: "calc", op: "worst", columns: [1, 2, 3] },
          number,
          number,
          number,
          { kind: "calc", op: "average", columns: [6, 7, 8] },
          { kind: "calc", op: "worst", columns: [6, 7, 8] },
        ]),
      },
      { kind: "tip", text: "Same average? Pick the driver whose worst try is better." },
      boxes(
        4,
        { id: "split", label: "Our split, and why" },
        { id: "handoff", label: "How the handoff went" }
      ),
      {
        kind: "table",
        id: "full-runs",
        head: ["Full run together", "Score or time", "What went wrong"],
        widths: [0.9, 1, 2.4],
        phone: [6, 3, 3],
        rowName: "Full run",
        rows: numbered(3, [short, text]),
      },
      { kind: "tip", text: "Check the current manual for when drivers are allowed to switch." },
    ],
  },
  {
    letter: "G",
    slug: "pit-and-match-card",
    title: "Pit and Match Card",
    need: "Pack, reset and queue without guessing",
    when: "you’re getting ready for your next match",
    next: { letter: "M", why: "After the event" },
    blocks: [
      fields(["match", "Match"], ["queue", "Queue time"], ["field", "Field"], ["partner", "Partner"]),
      {
        kind: "table",
        id: "checks",
        head: ["Robot check", "Who", "Done"],
        widths: [2.6, 1.2, 0.5],
        phone: [6, 4, 2],
        rows: [
          ["Charged battery in, used one on the charger", short, check],
          ["Controller charged, right program picked", short, check],
          ["Pins or screws, shafts and mounts are tight", short, check],
          ["Wires are clear of moving parts", short, check],
          ["Air tubing has no leaks (if you use air)", short, check],
          ["Checked the part that took a hit", short, check],
        ],
      },
      {
        kind: "table",
        id: "partner",
        head: ["Agree with your partner", "Us", "Them"],
        widths: [1.2, 1.5, 1.5],
        phone: [6, 3, 3],
        rows: [
          ["What works best today", text, text],
          ["What isn’t working", text, text],
          ["Where we start", text, text],
          ["What auto does", text, text],
        ],
      },
      boxes(
        4,
        { id: "first-job", label: "Our first job" },
        { id: "fallback", label: "If that fails, we’ll…" },
        { id: "last-15", label: "Last 15 seconds" }
      ),
      { kind: "tip", text: "This isn’t an official inspection sheet. Check the rules for your event." },
    ],
  },
  {
    letter: "H",
    slug: "worlds-shared-plan",
    title: "Worlds Shared Plan",
    need: "Share travel, meals and practice field duties",
    when: "you’ve qualified and every family needs the same plan",
    blocks: [
      {
        kind: "table",
        id: "plan",
        head: ["What to arrange", "Who", "Details or deadline", "Done"],
        widths: [1.6, 1, 1.9, 0.5],
        phone: [6, 6, 4, 2],
        rows: [
          "Invitation, registration and forms",
          "Hotel, and the walk to the entrance",
          "Adults, rides and meeting points",
          "How we split the costs",
          "Meals, allergies and a backup",
          "Practice space and time slots",
          "Field tiles, walls and game pieces",
          "Set-up and pack-up",
          "What comes home, what stays",
        ].map((job): Cell[] => [job, short, text, check]),
      },
      boxes(
        5,
        { id: "phones", label: "Phone numbers for the day" },
        { id: "meet", label: "Where we meet if phones die" }
      ),
      boxes(4, { id: "teams", label: "Teams we want to meet, and what we’ll ask" }),
    ],
  },
  {
    letter: "I",
    slug: "meeting-log",
    title: "Meeting Log",
    need: "Remember what got done and what comes next",
    when: "you want everyone to know what got done and what’s next",
    blocks: [
      fields(["date", "Date"], ["here", "Who’s here"]),
      boxes(3, { id: "goals", label: "Goals for today" }),
      {
        kind: "table",
        id: "done",
        head: ["What got done", "Who", "Did it work?"],
        widths: [2, 1, 1.4],
        phone: [6, 3, 3],
        rowName: "Done",
        rows: times(4, [text, short, text]),
      },
      boxes(
        4,
        {
          id: "blocking",
          label: "What’s blocking us",
          hint: "Missing parts, a rule question, something that won’t work",
        },
        {
          id: "new-teammate",
          label: "A new teammate’s job today",
          hint: "Something small they can finish, then explain",
        }
      ),
      {
        kind: "table",
        id: "next",
        head: ["Next job", "Who", "By when"],
        widths: [2, 1, 1],
        phone: [6, 3, 3],
        rowName: "Next job",
        rows: times(4, [text, short, short]),
      },
      { kind: "tip", text: "Want to type it instead? The free notebook at vexkan.ca/guide has this page." },
    ],
  },
  {
    letter: "J",
    slug: "notebook-page",
    title: "Notebook Page",
    need: "Explain a real decision at judging",
    when: "you changed or tested something and want to explain it later",
    blocks: [
      fields(["title", "Title"], ["date", "Date"], ["who", "Who"]),
      {
        kind: "checks",
        id: "stage",
        label: "Stage:",
        options: ["Problem", "Ideas", "Choose", "Build", "Test", "Improve"],
      },
      boxes(
        3,
        { id: "wanted", label: "What we wanted it to do" },
        { id: "happened", label: "What happened instead" }
      ),
      boxes(6, { id: "sketch", label: "Sketch or photo", hint: "Label the part that matters.", sketch: true }),
      boxes(
        3,
        { id: "changed", label: "What we changed", hint: "Ratios, sizes, port numbers, settings" },
        { id: "other-idea", label: "Another idea we thought about", hint: "Why didn’t you pick it?" }
      ),
      boxes(
        2,
        { id: "before", label: "Numbers before" },
        { id: "after", label: "Numbers after" },
        { id: "runs", label: "How many runs?" }
      ),
      boxes(
        2,
        { id: "not-fixed", label: "What’s still not fixed" },
        { id: "next-step", label: "Next step, and who" }
      ),
      { kind: "tip", text: "Judges look for real numbers. Include the tests that failed." },
    ],
  },
  {
    letter: "K",
    slug: "pick-a-design",
    title: "Pick a Design",
    need: "Choose between two or three ideas",
    when: "you have two or three ideas and can’t agree",
    next: { letter: "D", why: "Test your top two ideas" },
    blocks: [
      fields(["job", "Job it has to do"], ["date", "Date"], ["who", "Who"]),
      boxes(
        7,
        { id: "idea-a", label: "Idea A", hint: "Sketch it.", sketch: true },
        { id: "idea-b", label: "Idea B", hint: "Sketch it.", sketch: true },
        { id: "idea-c", label: "Idea C", hint: "Sketch it.", sketch: true }
      ),
      {
        kind: "table",
        id: "scores",
        head: ["Score each one, 1 (weak) to 5 (strong)", "A", "B", "C"],
        widths: [2.4, 0.8, 0.8, 0.8],
        phone: [6, 2, 2, 2],
        rows: [
          ["Works every time", upTo(5), upTo(5), upTo(5)],
          ["Scores fast", upTo(5), upTo(5), upTo(5)],
          ["Easy to build", upTo(5), upTo(5), upTo(5)],
          ["Easy to fix", upTo(5), upTo(5), upTo(5)],
          ["Can take a hit", upTo(5), upTo(5), upTo(5)],
          [{ kind: "text", lead: "Something else:" }, upTo(5), upTo(5), upTo(5)],
          ["Total", total, total, total],
        ],
      },
      boxes(
        4,
        { id: "picked", label: "What we picked, and why" },
        { id: "dropped", label: "What we dropped, and why" }
      ),
      { kind: "tip", text: "Close totals? Build a quick version of both and test them with Toolbox D." },
    ],
  },
  {
    letter: "L",
    slug: "scouting-sheet",
    title: "Scouting Sheet",
    need: "Find a good alliance partner",
    when: "you’re looking for an alliance partner or getting ready for an opponent",
    blocks: [
      fields(["event", "Event"], ["date", "Date"], ["scout", "Scout"]),
      {
        kind: "table",
        id: "teams",
        head: ["Team", "Match", "What they do well", "What goes wrong", "Auto works?", "Fit with us (1 to 5)"],
        widths: [0.9, 0.8, 1.7, 1.7, 1, 0.8],
        phone: [3, 3, 6, 6, 3, 3],
        rowName: "Row",
        rows: times(9, [short, short, text, text, short, upTo(5)]),
      },
      boxes(
        4,
        { id: "need", label: "What we need a partner to do" },
        { id: "picks", label: "Our top three picks, and why" }
      ),
      { kind: "tip", text: "Write what you saw, not what you heard. Watch a team more than once." },
    ],
  },
  {
    letter: "M",
    slug: "tournament-debrief",
    title: "Tournament Debrief",
    need: "Learn from a tournament",
    when: "the event is over and you still remember it",
    blocks: [
      fields(["event", "Event"], ["date", "Date"], ["rank", "Rank and record"], ["awards", "Awards"]),
      {
        kind: "table",
        id: "matches",
        head: ["Match", "Score", "Auto worked?", "What went wrong"],
        widths: [0.8, 0.8, 0.8, 2.6],
        phone: [2, 2, 2, 6],
        rowName: "Row",
        rows: times(8, [short, short, check, text]),
      },
      boxes(
        3,
        { id: "held-up", label: "What held up" },
        { id: "broke", label: "What broke, and when" }
      ),
      boxes(2, { id: "learned", label: "What we learned from another team" }),
      {
        kind: "table",
        id: "fixes",
        head: ["Fix before the next event, worst one first", "Who", "By when"],
        widths: [2.6, 1, 1],
        phone: [6, 3, 3],
        rowName: "Fix",
        rows: ["1.", "2.", "3."].map((lead): Cell[] => [{ kind: "text", lead }, short, short]),
      },
    ],
  },
];

export function getSheet(slug: string): Sheet | undefined {
  return SHEETS.find((s) => s.slug === slug);
}

export function sheetByLetter(letter: SheetLetter): Sheet {
  /* Every letter in the type is in the list; a test holds that true. */
  return SHEETS.find((s) => s.letter === letter) as Sheet;
}

export function sheetHref(sheet: Pick<Sheet, "slug">): string {
  return `/guide/worksheets/${sheet.slug}`;
}

export function whenToUse(sheet: Pick<Sheet, "when">): string {
  return `Use this when ${sheet.when}.`;
}

export function getTable(sheet: Sheet, id: string): TableBlock | undefined {
  return sheet.blocks.find((b): b is TableBlock => b.kind === "table" && b.id === id);
}

/** What to call a row: its printed name, "Run 3", or "Driver 2" when it starts with an empty box. */
export function rowLabel(table: TableBlock, r: number): string {
  const first = table.rows[r][0];
  if (typeof first === "string") return /^\d+$/.test(first) ? `${table.rowName ?? "Row"} ${first}` : first;
  if (first.kind === "check" && first.label) return first.label;
  if (!table.rowName && first.kind === "text" && first.lead) return first.lead.replace(/:$/, "");
  return `${table.rowName ?? "Row"} ${r + 1}`;
}
