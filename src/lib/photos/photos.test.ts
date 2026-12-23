import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parsePhotos, photoSrc, uploadedName } from "./rules";
import { photosFor } from "./sitePhotos";
import { getSlot, slots } from "./slots";
import { filesIn } from "./store";

const A = photoSrc("11111111-1111-4111-8111-111111111111.jpg");
const B = photoSrc("22222222-2222-4222-8222-222222222222.jpg");
const hero = slots["home-hero"];
const photo = (src: string, alt = "A robot.") => ({ src, alt });

describe("the spots", () => {
  it("start with photographs that exist and pass their own rules", () => {
    for (const [id, slot] of Object.entries(slots)) {
      expect(parsePhotos(slot.originals, slot), id).toEqual(slot.originals);
      for (const p of slot.originals) expect(existsSync(`public${p.src}`), p.src).toBe(true);
    }
  });

  it("does not mistake built-in names for spots", () => {
    expect(getSlot("constructor")).toBeUndefined();
    expect(getSlot(undefined)).toBeUndefined();
  });
});

describe("parsePhotos", () => {
  it("takes uploads and that spot's originals, trimmed", () => {
    expect(parsePhotos([{ src: A, alt: " A robot. ", caption: " " }, hero.originals[0]], hero)).toEqual([
      photo(A),
      hero.originals[0],
    ]);
  });

  it("refuses anything that is not a photograph of ours", () => {
    for (const src of [
      "https://example.com/x.jpg",
      "/site-photos/../../etc/passwd",
      "/site-photos/x.jpg",
      "/admin",
      slots["about-table"].originals[0].src,
    ]) {
      expect(typeof parsePhotos([photo(src)], hero), src).toBe("string");
    }
  });

  it("refuses missing descriptions, doubles, wrong counts and nonsense", () => {
    expect(typeof parsePhotos([photo(A, "  ")], hero)).toBe("string");
    expect(typeof parsePhotos([photo(A), photo(A)], hero)).toBe("string");
    expect(typeof parsePhotos([], hero)).toBe("string");
    expect(typeof parsePhotos([photo(A), photo(B)], slots["home-band"])).toBe("string");
    expect(typeof parsePhotos([photo(A), photo(B)], slots["home-classes"])).toBe("string");
    for (const bad of [null, "x", [null], [{ src: 1 }]]) expect(typeof parsePhotos(bad, hero)).toBe("string");
  });
});

describe("what a page shows", () => {
  it("is the club's choice, or the originals", () => {
    expect(photosFor("home-hero", { "home-hero": [photo(A)] })).toEqual([photo(A)]);
    expect(photosFor("home-hero", {})).toBe(hero.originals);
  });

  it("falls back to the originals if a saved row is unusable", () => {
    expect(photosFor("home-hero", { "home-hero": [] })).toBe(hero.originals);
    expect(photosFor("home-hero", { "home-hero": "junk" })).toBe(hero.originals);
  });
});

describe("uploaded files", () => {
  it("are told apart from photographs that ship with the site", () => {
    expect(uploadedName(A)).toBe("11111111-1111-4111-8111-111111111111.jpg");
    expect(uploadedName("/photos/all/wechatimg25.jpg")).toBeNull();
    expect([...filesIn({ a: [photo(A), hero.originals[0]], b: [photo(A), photo(B)], c: null })]).toHaveLength(2);
  });
});

describe("the page's read", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://db.example.com/");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses saved rows", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([{ slot: "home-band", photos: [photo(A)] }])));
    const { sitePhotos } = await import("./sitePhotos");
    expect((await sitePhotos())("home-band")).toEqual([photo(A)]);
  });

  it("shows the originals when the database is down or not set up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 404 })));
    const { sitePhotos } = await import("./sitePhotos");
    expect((await sitePhotos())("home-band")).toBe(slots["home-band"].originals);
  });
});
