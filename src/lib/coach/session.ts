import { createHmac, timingSafeEqual } from "node:crypto";
import { isSupabaseConfigured } from "@/lib/kiosk/supabaseStore";

/**
 * The gate on the AI coach: one code, COACH_CODE, that an adult gives to their
 * students. It keeps a grown-up involved and strangers off the bill.
 *
 * A right answer earns a signed cookie. Changing the code cancels them all.
 */
export const COACH_COOKIE = "ai_coach";
/* A month, so a team isn't asked for the code again at every meeting. */
const MAX_AGE_S = 30 * 24 * 60 * 60;

function code(): string | null {
  return process.env.COACH_CODE?.trim().toLowerCase() || null;
}

/**
 * On only when there is a key, a code, and somewhere to count questions. Counting
 * in memory is fine on one computer, but Vercel runs many copies of the site.
 */
export function isCoachOn(): boolean {
  const canCount = isSupabaseConfigured() || !process.env.VERCEL;
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim() && code() && canCount);
}

function hmac(text: string): Buffer {
  return createHmac("sha256", code() ?? "").update(text).digest();
}

/** Capitals don't matter, because phones add them. Compared as digests, so nothing leaks by timing. */
export function checkCoachCode(candidate: unknown): boolean {
  const expected = code();
  if (!expected || typeof candidate !== "string") return false;
  return timingSafeEqual(hmac(candidate.trim().toLowerCase()), hmac(expected));
}

export function coachCookie(now: number = Date.now()) {
  const expiresAt = String(now + MAX_AGE_S * 1000);
  return {
    name: COACH_COOKIE,
    value: `${expiresAt}.${hmac(`coach:${expiresAt}`).toString("hex")}`,
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/guide/ask/coach",
  };
}

export function verifyCoachCookie(value: string | undefined, now: number = Date.now()): boolean {
  if (!value || !code()) return false;
  const [expiresAt, signature = ""] = value.split(".");
  if (!(Number(expiresAt) > now)) return false;
  const given = Buffer.from(signature, "hex");
  const expected = hmac(`coach:${expiresAt}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Wrong codes from one address. Kept in memory, so each copy of the site counts
 * for itself: enough to make guessing slow. Generous, because a school shares one
 * address and a class typing the code together will make mistakes.
 */
const WINDOW_MS = 10 * 60 * 1000;
const WRONG_LIMIT = 30;
const wrong = new Map<string, number[]>();

const recent = (address: string, now: number) =>
  (wrong.get(address) ?? []).filter((t) => t > now - WINDOW_MS);

export function mayTryCode(address: string, now: number = Date.now()): boolean {
  return recent(address, now).length < WRONG_LIMIT;
}

export function noteWrongCode(address: string, now: number = Date.now()): void {
  for (const key of wrong.keys()) if (recent(key, now).length === 0) wrong.delete(key);
  wrong.set(address, [...recent(address, now), now]);
}
