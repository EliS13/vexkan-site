import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The scorekeeper gate: one passcode, LIVE_ADMIN_PASSCODE, checked only here on
 * the server. Separate from the kiosk's organizer passcode on purpose, because
 * that one opens the members' records and a scorekeeper does not need them.
 *
 * A right answer earns a signed cookie, so a phone that reloads the page
 * mid-match is not asked again. Changing the passcode cancels every cookie.
 */
export const LIVE_COOKIE = "live_admin";
const MAX_AGE_S = 12 * 60 * 60;

function passcode(): string | null {
  return process.env.LIVE_ADMIN_PASSCODE?.trim() || null;
}

export function isLiveAdminConfigured(): boolean {
  return passcode() !== null;
}

function hmac(text: string): Buffer {
  return createHmac("sha256", passcode() ?? "").update(text).digest();
}

/** Compared as digests, so neither the content nor the length leaks by timing. */
export function checkLivePasscode(candidate: unknown): boolean {
  const expected = passcode();
  if (!expected || typeof candidate !== "string") return false;
  return timingSafeEqual(hmac(candidate.trim()), hmac(expected));
}

export function liveCookie(now: number = Date.now()) {
  const expiresAt = String(now + MAX_AGE_S * 1000);
  return {
    name: LIVE_COOKIE,
    value: `${expiresAt}.${hmac(`live:${expiresAt}`).toString("hex")}`,
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/live/admin",
  };
}

export function verifyLiveCookie(value: string | undefined, now: number = Date.now()): boolean {
  if (!value || !isLiveAdminConfigured()) return false;
  const [expiresAt, signature = ""] = value.split(".");
  if (!(Number(expiresAt) > now)) return false;
  const given = Buffer.from(signature, "hex");
  const expected = hmac(`live:${expiresAt}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
