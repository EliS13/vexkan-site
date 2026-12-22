import { promises as fs } from "node:fs";
import path from "node:path";
import { isSupabaseConfigured, rest } from "@/lib/kiosk/supabaseStore";
import type { LiveScores, MatchRecord, Side } from "./scoring";

/**
 * Where match scores are kept: the club's Postgres, or a JSON file when no
 * database is configured, so the pages can be tried locally without touching
 * the real one. Every write is safe to repeat, because a scorekeeper on bad
 * wifi will tap the button again.
 */

type Row = { match: number; status: "playing" | "final"; red: Side | null; blue: Side | null };

const FILE = path.join(process.cwd(), ".data", "live.json");

function usesDatabase(): boolean {
  if (isSupabaseConfigured()) return true;
  // A file on Vercel is lost between requests. Fail instead of forgetting scores.
  if (process.env.VERCEL) throw new Error("The scores database is not configured.");
  return false;
}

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

export async function readScores(): Promise<LiveScores> {
  // Taken before the read, so a slow read never looks newer than it is.
  const now = Date.now();
  const rows = usesDatabase()
    ? ((await rest("live_matches?select=match,status,red,blue&order=match")) as Row[])
    : await readFile();
  const matches = rows.map(
    (r): MatchRecord =>
      r.status === "final" && r.red && r.blue
        ? { match: r.match, status: "final", red: r.red, blue: r.blue }
        : { match: r.match, status: "playing" },
  );
  return { matches, now };
}

/** Puts a match on the field, taking off whichever one was there. */
export async function startMatch(match: number): Promise<void> {
  const { matches } = await readScores();
  if (matches.some((m) => m.match === match && m.status === "final")) {
    throw new Error(`Match ${match} already has a final score. Clear it first to play it again.`);
  }
  if (usesDatabase()) {
    await rest(`live_matches?status=eq.playing&match=neq.${match}`, { method: "DELETE" });
    await rest("live_matches?on_conflict=match", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates" },
      body: JSON.stringify({ match, status: "playing" }),
    });
    return;
  }
  const rows = (await readFile()).filter((r) => r.status !== "playing");
  await writeFile([...rows, { match, status: "playing", red: null, blue: null }]);
}

/** Undoes a start. Never touches a saved score. */
export async function stopMatch(match: number): Promise<void> {
  if (usesDatabase()) {
    await rest(`live_matches?match=eq.${match}&status=eq.playing`, { method: "DELETE" });
    return;
  }
  await writeFile((await readFile()).filter((r) => r.match !== match || r.status !== "playing"));
}

export async function saveFinal(match: number, red: Side, blue: Side): Promise<void> {
  const row: Row = { match, status: "final", red, blue };
  if (usesDatabase()) {
    await rest("live_matches?on_conflict=match", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify(row),
    });
    return;
  }
  await writeFile([...(await readFile()).filter((r) => r.match !== match), row]);
}

export async function clearScore(match: number): Promise<void> {
  if (usesDatabase()) {
    await rest(`live_matches?match=eq.${match}`, { method: "DELETE" });
    return;
  }
  await writeFile((await readFile()).filter((r) => r.match !== match));
}
