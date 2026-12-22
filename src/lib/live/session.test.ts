import { afterEach, beforeEach, expect, it } from "vitest";
import { checkLivePasscode, liveCookie, verifyLiveCookie } from "./session";

beforeEach(() => { process.env.LIVE_ADMIN_PASSCODE = "test-code"; });
afterEach(() => { delete process.env.LIVE_ADMIN_PASSCODE; });

it("accepts only the right passcode", () => {
  expect(checkLivePasscode("test-code")).toBe(true);
  expect(checkLivePasscode(" test-code ")).toBe(true);
  for (const bad of ["", "test-cod", "TEST-CODE", null, undefined, 5]) {
    expect(checkLivePasscode(bad)).toBe(false);
  }
});

it("stays shut when no passcode is set", () => {
  const { value } = liveCookie();
  delete process.env.LIVE_ADMIN_PASSCODE;
  expect(checkLivePasscode("")).toBe(false);
  expect(verifyLiveCookie(value)).toBe(false);
});

it("refuses forged, expired and outdated cookies", () => {
  const { value } = liveCookie();
  const [expiresAt, signature] = value.split(".");
  expect(verifyLiveCookie(value)).toBe(true);
  expect(verifyLiveCookie(undefined)).toBe(false);
  expect(verifyLiveCookie(`${Number(expiresAt) + 1}.${signature}`)).toBe(false);
  expect(verifyLiveCookie(expiresAt)).toBe(false);
  expect(verifyLiveCookie(value, Number(expiresAt) + 1)).toBe(false);
  process.env.LIVE_ADMIN_PASSCODE = "changed";
  expect(verifyLiveCookie(value)).toBe(false);
});
