import { describe, it, expect } from "vitest";
import { match, verify, save, importEntries, recover, isDescriptor, type Stored } from "./store.ts";
import { isPrivateAddress } from "./lan.ts";

/*
 * Real-length descriptors this time: the server rejects anything that is not
 * 128 numbers, so the tests have to send what a camera would.
 */
function face(seed: number): number[] {
  return Array.from({ length: 128 }, (_, i) => (i === 0 ? seed : 0));
}
const ada = face(0);
const grace = face(5);
const adaAgain = face(0.05);

const adaMember = { id: "m-ada", firstName: "Ada", lastName: "Lovelace" };
const graceMember = { id: "m-grace", firstName: "Grace", lastName: "Hopper" };
const roster = [adaMember, graceMember];

describe("matching on the home server", () => {
  it("identifies a face against enrolled roster members", () => {
    const stored: Stored = {
      "m-ada": { name: "ada lovelace", descriptors: [ada] },
      "m-grace": { name: "grace hopper", descriptors: [grace] },
    };
    const { reply } = match(stored, roster, [adaAgain]);
    expect(reply.results[0]).toMatchObject({ memberId: "m-ada", decision: "accept" });
    expect(reply.enrolledIds.sort()).toEqual(["m-ada", "m-grace"]);
  });

  it("never matches a template whose member is not on the roster sent", () => {
    const stored: Stored = { "gone": { name: "somebody else", descriptors: [ada] } };
    const { reply } = match(stored, roster, [adaAgain]);
    expect(reply.results[0].decision).toBe("unknown");
    expect(reply.orphaned).toBe(1);
  });

  it("re-links a template whose id moved, by name, and says the store changed", () => {
    const stored: Stored = { "old-ada": { name: "ada lovelace", descriptors: [ada] } };
    const { next, changed, reply } = match(stored, roster, []);
    expect(changed).toBe(true);
    expect(Object.keys(next)).toEqual(["m-ada"]);
    expect(reply.enrolledIds).toEqual(["m-ada"]);
  });
});

describe("verifying one claimed member", () => {
  it("returns the distance to that member's closest angle", () => {
    const stored: Stored = { "m-ada": { name: "ada lovelace", descriptors: [grace, ada] } };
    const { reply } = verify(stored, roster, "m-ada", adaAgain);
    expect(reply.enrolled).toBe(true);
    expect(reply.distance).toBeCloseTo(0.05);
  });

  it("answers whether somebody is enrolled without a face", () => {
    const { reply } = verify({}, roster, "m-ada", null);
    expect(reply).toEqual({ enrolled: false, distance: null });
  });
});

describe("saving and importing", () => {
  it("replaces a member's angles outright", () => {
    const stored = save({ "m-ada": { name: "ada lovelace", descriptors: [grace] } }, adaMember, [ada]);
    expect(stored["m-ada"].descriptors).toEqual([ada]);
  });

  it("imports a device's templates without overwriting what the server holds", () => {
    const stored: Stored = { "m-ada": { name: "ada lovelace", descriptors: [ada] } };
    const { next, added, skipped } = importEntries(stored, {
      "m-ada": { name: "ada lovelace", descriptors: [grace] },
      "m-grace": { name: "grace hopper", descriptors: [grace] },
      "v1-row": [ada],
      "junk": { name: "x", descriptors: [[1, 2, 3]] },
    });
    expect(next["m-ada"].descriptors).toEqual([ada]);
    expect(next["m-grace"].descriptors).toEqual([grace]);
    expect(next["v1-row"]).toEqual({ name: "", descriptors: [ada] });
    expect(next["junk"]).toBeUndefined();
    expect({ added, skipped }).toEqual({ added: 2, skipped: 2 });
  });
});

describe("recovering from sign-up photos", () => {
  it("reattaches a stranded template before seeding from a photo", () => {
    const stored: Stored = { "lost": { name: "", descriptors: [ada, face(0.01)] } };
    const { next, reclaimed, seeded } = recover(stored, roster, [
      { memberId: "m-ada", descriptor: adaAgain },
      { memberId: "m-grace", descriptor: grace },
    ]);
    expect(reclaimed).toBe(1);
    expect(seeded).toBe(1);
    expect(next["m-ada"].descriptors).toHaveLength(2);
    expect(next["m-grace"].descriptors).toEqual([grace]);
    expect(next["lost"]).toBeUndefined();
  });

  it("ignores photos for people who are not on the roster", () => {
    const { seeded } = recover({}, roster, [{ memberId: "stranger", descriptor: ada }]);
    expect(seeded).toBe(0);
  });
});

describe("input and network checks", () => {
  it("accepts only 128 finite numbers as a descriptor", () => {
    expect(isDescriptor(ada)).toBe(true);
    expect(isDescriptor([1, 2, 3])).toBe(false);
    expect(isDescriptor(face(Number.NaN))).toBe(false);
  });

  it("treats home-network and loopback addresses as inside the house", () => {
    for (const ip of ["10.0.0.69", "192.168.1.4", "172.20.0.1", "127.0.0.1", "::1", "::ffff:10.0.0.5", "fe80::1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ["68.146.16.118", "172.32.0.1", "8.8.8.8", "2001:4860::1", undefined]) {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  });
});
