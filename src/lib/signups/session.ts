import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The gate on the sign-ups page: one passcode, SIGNUPS_ADMIN_PASSCODE, checked
 * only here on the server. Separate from the kiosk's and the scorekeeper's,
 * because this one opens parents' contact details.
 *
 * A right answer earns a signed cookie. Changing the passcode cancels them all.
 */
export const SIGNUPS_COOKIE = "signups_admin";
const MAX_AGE_S = 12 * 60 * 60;

function passcode(): string | null {
  return process.env.SIGNUPS_ADMIN_PASSCODE?.trim() || null;
}

export function isSignupsAdminConfigured(): boolean {
  return passcode() !== null;
}

function hmac(text: string): Buffer {
  return createHmac("sha256", passcode() ?? "").update(text).digest();
}

/** Compared as digests, so neither the content nor the length leaks by timing. */
export function checkSignupsPasscode(candidate: unknown): boolean {
  const expected = passcode();
  if (!expected || typeof candidate !== "string") return false;
  return timingSafeEqual(hmac(candidate.trim()), hmac(expected));
}

export function signupsCookie(now: number = Date.now()) {
  const expiresAt = String(now + MAX_AGE_S * 1000);
  return {
    name: SIGNUPS_COOKIE,
    value: `${expiresAt}.${hmac(`signups:${expiresAt}`).toString("hex")}`,
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/admin",
  };
}

export function verifySignupsCookie(value: string | undefined, now: number = Date.now()): boolean {
  if (!value || !isSignupsAdminConfigured()) return false;
  const [expiresAt, signature = ""] = value.split(".");
  if (!(Number(expiresAt) > now)) return false;
  const given = Buffer.from(signature, "hex");
  const expected = hmac(`signups:${expiresAt}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
