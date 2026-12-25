import { CLUB_TIMEZONE } from "@/lib/kiosk/schedule";
import { isSupabaseConfigured, rest } from "@/lib/kiosk/supabaseStore";

/**
 * Counts the day's questions, so a busy day can't run up the bill. It keeps a
 * date and a number, and nothing about who asked or what.
 */
const DEFAULT_LIMIT = 50;

export function dailyLimit(): number {
  const raw = process.env.COACH_DAILY_LIMIT?.trim();
  if (!raw) return DEFAULT_LIMIT;
  const n = Number(raw);
  /* A typing mistake must not take the limit away. */
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_LIMIT;
}

/** Today at the club, as 2026-12-24. */
export function clubDay(now: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLUB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
}

/* Only when there is no database, which means on somebody's own computer. */
const local = { day: "", questions: 0 };

/** Takes one of today's questions. False when they are used up. Throws if it can't tell. */
export async function takeQuestion(now: number = Date.now()): Promise<boolean> {
  const limit = dailyLimit();
  if (limit === 0) return false;
  const day = clubDay(now);

  if (isSupabaseConfigured()) {
    /* One statement in the database, so two questions at once can't both take the last place. */
    const taken = await rest("rpc/count_coach_question", {
      method: "POST",
      body: JSON.stringify({ p_day: day, p_limit: limit }),
    });
    return taken === true;
  }

  if (process.env.VERCEL) throw new Error("There is no database to count the coach's questions in.");
  if (local.day !== day) Object.assign(local, { day, questions: 0 });
  if (local.questions >= limit) return false;
  local.questions += 1;
  return true;
}
