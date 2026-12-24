import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

/*
 * /admin and /enroll open for anybody and ask for the passcode on screen.
 * Whatever they hand their client component is written into the page's HTML,
 * so it has to be safe to read without the passcode.
 */
vi.mock("@/lib/kiosk/store", () => ({
  getState: async () => ({
    members: [{ id: "m1", firstName: "Ada", lastName: "Stone", photoUrl: "data:image/ada" }],
    sessions: [{ id: "s1", memberId: "m1", signedInAt: "2026-12-01T00:00:00.000Z" }],
    groups: [{ id: "g1", name: "595Y" }],
    now: 0,
  }),
}));
// The components need a browser; only what they are handed matters here.
vi.mock("./admin/Admin", () => ({ Admin: () => null }));
vi.mock("./enroll/Enroll", () => ({ Enroll: () => null }));

const sentToBrowser = async (page: () => ReactElement | Promise<ReactElement>) =>
  JSON.stringify((await page()).props);

describe("pages behind the passcode", () => {
  beforeEach(() => vi.stubEnv("KIOSK_ADMIN_PASSCODE", "a-passcode"));

  it("admin sends no member data before the passcode", async () => {
    const { default: AdminPage } = await import("./admin/page");
    expect(await sentToBrowser(AdminPage)).not.toMatch(/Ada|Stone|data:image|2026-12-01|595Y/);
  });

  it("enroll sends no member data before the passcode", async () => {
    const { default: EnrollPage } = await import("./enroll/page");
    expect(await sentToBrowser(EnrollPage)).not.toMatch(/Ada|Stone|data:image|2026-12-01|595Y/);
  });
});
