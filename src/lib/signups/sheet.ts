import type { Signup, SignupKind } from "./signup";
import { targetTitle } from "./target";
import { buildXlsx, type Column } from "./xlsx";

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const COLUMNS: Column[] = [
  { title: "Student first name", width: 20 },
  { title: "Student last name", width: 20 },
  { title: "Grade", width: 14 },
  { title: "Parent or guardian", width: 26 },
  { title: "Email", width: 32 },
  { title: "Phone", width: 18 },
  { title: "Notes", width: 44 },
  { title: "Status", width: 12 },
  { title: "Signed up", width: 20 },
];

/** "2027-01-09 14:30", as the clock on a Calgary wall read it. */
export function calgaryTime(iso: string): string {
  return new Date(iso)
    .toLocaleString("sv-SE", { timeZone: "America/Edmonton" })
    .slice(0, 16);
}

/** Everyone signed up for one workshop or program, oldest first. */
export function signupsWorkbook(kind: SignupKind, slug: string, signups: Signup[]) {
  return {
    filename: `${slug.replace(/[^a-z0-9-]+/gi, "-")}-signups.xlsx`,
    content: buildXlsx(
      targetTitle(kind, slug),
      COLUMNS,
      signups.map((s) => [
        s.studentFirst,
        s.studentLast,
        s.studentGrade,
        s.guardianName,
        s.guardianEmail,
        s.guardianPhone,
        s.notes,
        s.status,
        calgaryTime(s.createdAt),
      ]),
    ),
  };
}
