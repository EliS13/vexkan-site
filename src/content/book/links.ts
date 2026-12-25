export interface BookLink {
  name: string;
  url: string;
}

export interface LinkGroup {
  id: string;
  title: string;
  links: BookLink[];
}

/** Every link printed in the book, grouped by what a reader is trying to do. */
export const LINK_GROUPS: LinkGroup[] = [
  {
    id: "games",
    title: "This season’s games and manuals",
    links: [
      { name: "VEX IQ current game and manual", url: "https://www.vexrobotics.com/iq/competition/viqc-current-game" },
      { name: "VEX V5 current game and manual", url: "https://www.vexrobotics.com/v5/competition/vrc-current-game" },
    ],
  },
  {
    id: "kits",
    title: "Kits",
    links: [
      { name: "VEX IQ 2nd Generation Competition Kit", url: "https://www.vexrobotics.com/iq-competition-kits.html" },
      { name: "VEX V5 Competition Super Kit", url: "https://www.vexrobotics.com/v5-competition-super-kit.html" },
    ],
  },
  {
    id: "building",
    title: "Building and safety",
    links: [
      { name: "Building Your First IQ 2nd Generation Robot", url: "https://kb.vex.com/hc/en-us/articles/4463836707476-Building-Your-First-Robot-with-VEX-IQ-2nd-gen" },
      { name: "Official IQ build instructions", url: "https://builds.vex.com/iq" },
      { name: "Official V5 build instructions", url: "https://builds.vex.com/v5" },
      { name: "VEX Library and hardware help", url: "https://kb.vex.com/" },
      { name: "VEX V5 robot safety (including working with pneumatics)", url: "https://kb.vex.com/hc/en-us/articles/360052788671-Precautions-and-Safety-Guidelines-When-Working-with-VEX-V5-Robots" },
    ],
  },
  {
    id: "coding",
    title: "Coding",
    links: [
      { name: "VEXcode downloads and coding resources", url: "https://code.vex.com/" },
      { name: "Start a VEXcode IQ C++ project", url: "https://kb.vex.com/hc/en-us/articles/360047058191-Starting-Downloading-and-Running-a-VEXcode-IQ-C-Project" },
      { name: "Start a VEXcode V5 Python project", url: "https://kb.vex.com/hc/en-us/articles/360045052352-Starting-Downloading-and-Running-a-Python-Project-in-VEXcode-V5" },
    ],
  },
  {
    id: "judging",
    title: "Notebooks, interviews and awards",
    links: [
      { name: "VEX engineering notebooks", url: "https://notebooks.vex.com/" },
      { name: "Engineering Notebook Rubrics (with a student-friendly version)", url: "https://library.globalrobotics.org/hc/en-us/articles/51134310278804-Engineering-Notebook-Rubrics" },
      { name: "Team Interview Rubrics (with a student-friendly version)", url: "https://library.globalrobotics.org/hc/en-us/articles/50475276523668-Team-Interview-Rubrics" },
      { name: "Judging Team Interviews", url: "https://library.globalrobotics.org/hc/en-us/articles/50473514403348-Judging-Team-Interviews" },
      { name: "Award Descriptions", url: "https://library.globalrobotics.org/hc/en-us/articles/50474217598612-Award-Descriptions" },
      { name: "Season, Code and Credit Summaries for Judging", url: "https://library.globalrobotics.org/hc/en-us/articles/52162950855828-Season-Code-and-Credit-Summaries-for-Judging" },
      { name: "Printable rubrics, forms and checklists", url: "https://library.globalrobotics.org/hc/en-us/articles/52207277648916-Printable-Resources-for-Competitions" },
      { name: "Student-Centered Policy", url: "https://library.globalrobotics.org/hc/en-us/articles/51372675292820-Student-Centered-Policy" },
    ],
  },
  {
    id: "events",
    title: "Events and Worlds",
    links: [
      { name: "VEX Events: competitions and registration", url: "https://events.vex.com/" },
      { name: "VEX Events support map", url: "https://events.vex.com/support" },
      { name: "How teams qualify for championships and VEX Worlds", url: "https://library.globalrobotics.org/hc/en-us/articles/50474731922836-Event-Qualifying-Criteria" },
      { name: "Official VEX Worlds site", url: "https://www.vexworlds.com/" },
      { name: "RECF’s event sheet", url: "https://recf.org/documents/2025/05/information-for-hotel-reservations-vex-robotics-world-championship-2026.pdf" },
    ],
  },
  {
    id: "club",
    title: "VexKan",
    links: [
      { name: "Club how-to guides and free tools", url: "https://vexkan.ca/guide" },
      /* The book prints this address twice. "VexKan.ca" is the other name for it. */
      { name: "VexKan programs and free resources", url: "https://vexkan.ca" },
    ],
  },
  {
    id: "projects",
    title: "Projects in the book",
    links: [
      { name: "GitHub: Math Assistant", url: "https://github.com/EliS13/MathAIAssistant" },
      { name: "VividGrasp project repository", url: "https://github.com/LenekyRadish/VividGrasp" },
    ],
  },
];

export const BOOK_LINKS: BookLink[] = LINK_GROUPS.flatMap((g) => g.links);

/** Where a link goes, short enough to read before tapping it. */
export function siteName(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}
