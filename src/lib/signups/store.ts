import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isSupabaseConfigured, rest } from "@/lib/kiosk/supabaseStore";
import type { Signup, SignupInput, SignupKind, SignupStatus } from "./signup";

/**
 * Where sign-ups are kept: the club's Postgres, or a JSON file when no database
 * is configured, so the forms can be tried locally without touching the real
 * one. Server only.
 */

type Row = {
  id: string;
  created_at: string;
  kind: SignupKind;
  slug: string;
  student_first: string;
  student_last: string;
  student_grade: string;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string;
  notes: string;
  status: SignupStatus;
  emailed_at: string | null;
};

const FILE = path.join(process.cwd(), ".data", "signups.json");

/** A file on Vercel is lost between requests, so there only a database counts. */
export function isStoreConfigured(): boolean {
  return isSupabaseConfigured() || !process.env.VERCEL;
}

function usesDatabase(): boolean {
  if (isSupabaseConfigured()) return true;
  if (process.env.VERCEL) throw new Error("The sign-ups database is not configured.");
  return false;
}

const toRow = (s: Signup): Row => ({
  id: s.id,
  created_at: s.createdAt,
  kind: s.kind,
  slug: s.slug,
  student_first: s.studentFirst,
  student_last: s.studentLast,
  student_grade: s.studentGrade,
  guardian_name: s.guardianName,
  guardian_email: s.guardianEmail,
  guardian_phone: s.guardianPhone,
  notes: s.notes,
  status: s.status,
  emailed_at: s.emailedAt,
});

const toSignup = (r: Row): Signup => ({
  id: r.id,
  createdAt: r.created_at,
  kind: r.kind,
  slug: r.slug,
  studentFirst: r.student_first,
  studentLast: r.student_last,
  studentGrade: r.student_grade,
  guardianName: r.guardian_name,
  guardianEmail: r.guardian_email,
  guardianPhone: r.guardian_phone,
  notes: r.notes,
  status: r.status,
  emailedAt: r.emailed_at,
});

async function readFile(): Promise<Row[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Row[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeFile(rows: Row[]): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(rows, null, 2), "utf8");
}

export async function createSignup(input: SignupInput): Promise<Signup> {
  const signup: Signup = {
    ...input,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    status: "new",
    emailedAt: null,
  };
  if (usesDatabase()) {
    await rest("signups", { method: "POST", body: JSON.stringify(toRow(signup)) });
  } else {
    await writeFile([...(await readFile()), toRow(signup)]);
  }
  return signup;
}

/** The API answers with at most this many rows, so longer lists come in pages. */
const PAGE = 1000;

/** Oldest first. With a target, only the sign-ups for that workshop or program. */
export async function listSignups(target?: { kind: SignupKind; slug: string }): Promise<Signup[]> {
  if (!usesDatabase()) {
    return (await readFile())
      .filter((r) => !target || (r.kind === target.kind && r.slug === target.slug))
      .map(toSignup);
  }
  const where = target ? `&kind=eq.${target.kind}&slug=eq.${encodeURIComponent(target.slug)}` : "";
  const rows: Row[] = [];
  for (;;) {
    const page = (await rest(
      `signups?select=*${where}&order=created_at,id&limit=${PAGE}&offset=${rows.length}`,
    )) as Row[];
    rows.push(...page);
    if (page.length < PAGE) return rows.map(toSignup);
  }
}

async function patch(id: string, change: Partial<Row>): Promise<void> {
  if (usesDatabase()) {
    await rest(`signups?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(change),
    });
    return;
  }
  await writeFile((await readFile()).map((r) => (r.id === id ? { ...r, ...change } : r)));
}

export function markEmailed(id: string): Promise<void> {
  return patch(id, { emailed_at: new Date().toISOString() });
}

export function setSignupStatus(id: string, status: SignupStatus): Promise<void> {
  return patch(id, { status });
}

export async function deleteSignup(id: string): Promise<void> {
  if (usesDatabase()) {
    await rest(`signups?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }
  await writeFile((await readFile()).filter((r) => r.id !== id));
}
