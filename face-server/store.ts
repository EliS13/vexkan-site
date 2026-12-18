/**
 * What the home face server knows, and every rule for changing it.
 *
 * Pure functions over a plain object, so the HTTP shell in server.ts is only
 * parsing and file I/O, and everything that decides who a face belongs to can
 * be tested without a socket. The matching rules are imported from the kiosk
 * itself rather than copied: a face the iPad would refuse must be refused here
 * too, and two copies of a threshold drift apart the first time one is tuned.
 *
 * The data has the same shape the iPad keeps in localStorage — member id to
 * { name, descriptors } — which is what lets an iPad's templates be copied up
 * whole, and what lets `relink` from the kiosk run here unchanged.
 */
import { identify, distanceToMember, planRecovery, type MatchResult, type PhotoFace } from "../src/lib/kiosk/matching.ts";
import { relink, personKey, type Entry, type Person } from "../src/lib/kiosk/faceStore.ts";

export type Stored = Record<string, Entry>;
export type { Person, Entry, PhotoFace };

/** The recognition net's output length. Anything else is not a face descriptor. */
export const DESCRIPTOR_LENGTH = 128;
/** Enrollment takes five; a few spare for anything that takes more later. */
export const MAX_ANGLES = 10;

export function isDescriptor(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

export function isPerson(value: unknown): value is Person {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" && p.id.length > 0 && p.id.length <= 200 &&
    typeof p.firstName === "string" && p.firstName.length <= 200 &&
    typeof p.lastName === "string" && p.lastName.length <= 200
  );
}

export type MatchReply = {
  /** One per descriptor sent, in the same order. */
  results: MatchResult[];
  /** Roster members who have a face here, after relinking. */
  enrolledIds: string[];
  /** Templates that belong to nobody on the roster sent. */
  orphaned: number;
};

/**
 * Squares the store against the roster, then identifies each descriptor.
 *
 * The roster comes from the device asking, which has just loaded it from the
 * club's database. Matching only against members on it keeps a stranded
 * template — somebody who left, or an id that moved — from ever winning a
 * match, which is the same rule the iPad applies on its own.
 *
 * An empty descriptor list is a status check: who is enrolled, before the
 * camera is used at all.
 */
export function match(
  stored: Stored,
  members: Person[],
  descriptors: number[][],
): { next: Stored; changed: boolean; reply: MatchReply } {
  const { next, changed, result } = relink(stored, members);
  const results = descriptors.map((d) => identify(d, result.enrolled));
  return {
    next,
    changed,
    reply: {
      results,
      enrolledIds: result.enrolled.map((f) => f.memberId),
      orphaned: result.orphaned.length,
    },
  };
}

/**
 * Distance from one face to one claimed member. The threshold is the
 * caller's: confirming one person uses the looser verification cutoff, and
 * that decision already lives in the kiosk beside the button that makes it.
 */
export function verify(
  stored: Stored,
  members: Person[],
  memberId: string,
  descriptor: number[] | null,
): { next: Stored; changed: boolean; reply: { enrolled: boolean; distance: number | null } } {
  const { next, changed } = relink(stored, members);
  const entry = next[memberId];
  const enrolled = !!entry && entry.descriptors.length > 0;
  const distance =
    enrolled && descriptor ? distanceToMember(descriptor, { memberId, descriptors: entry.descriptors }) : null;
  return { next, changed, reply: { enrolled, distance } };
}

/** Replaces a member's templates outright, as the iPad does: re-enrolling never mixes old angles with new. */
export function save(stored: Stored, member: Person, descriptors: number[][]): Stored {
  return { ...stored, [member.id]: { name: personKey(member), descriptors: descriptors.slice(0, MAX_ANGLES) } };
}

/**
 * Takes in templates copied up from a device.
 *
 * Never overwrites. Whatever the server already holds for a member was put
 * there deliberately, by an enrollment or an earlier copy, and a device that
 * has been sitting in a drawer since September should not be able to replace
 * it with something older. Rows with no valid descriptors are dropped rather
 * than stored as empty, because an empty row reads as "enrolled" to nothing
 * and as clutter to everyone.
 */
export function importEntries(
  stored: Stored,
  incoming: Record<string, unknown>,
): { next: Stored; added: number; skipped: number } {
  const next = { ...stored };
  let added = 0;
  let skipped = 0;
  for (const [id, raw] of Object.entries(incoming)) {
    if (!id || id.length > 200) { skipped++; continue; }
    /* A v1 device row is a bare descriptor list; v2 is { name, descriptors }. */
    const entry = Array.isArray(raw)
      ? { name: "", descriptors: raw }
      : raw && typeof raw === "object"
        ? (raw as { name?: unknown; descriptors?: unknown })
        : null;
    const descriptors = Array.isArray(entry?.descriptors)
      ? (entry.descriptors as unknown[]).filter(isDescriptor).slice(0, MAX_ANGLES)
      : [];
    if (next[id] || descriptors.length === 0) { skipped++; continue; }
    next[id] = { name: typeof entry?.name === "string" ? entry.name : "", descriptors };
    added++;
  }
  return { next, added, skipped };
}

/**
 * The "use the sign-up photos" repair, run against the server's store.
 *
 * Same order as on the iPad, for the same reason: a stranded template is
 * reattached whole first, keeping its five angles, and only members with no
 * template at all are seeded with the one angle their photograph gives.
 */
export function recover(
  stored: Stored,
  members: Person[],
  photos: PhotoFace[],
): { next: Stored; reclaimed: number; seeded: number } {
  const byId = new Map(members.map((m) => [m.id, m]));
  const { next: relinked, result } = relink(stored, members);
  const have = new Set(result.enrolled.map((f) => f.memberId));
  const usable = photos.filter((p) => byId.has(p.memberId) && !have.has(p.memberId));

  const next = { ...relinked };
  const { links } = planRecovery(result.orphaned, usable);
  let reclaimed = 0;
  for (const link of links) {
    const member = byId.get(link.memberId);
    const entry = next[link.orphanId];
    if (!member || !entry || next[member.id]) continue;
    delete next[link.orphanId];
    next[member.id] = { name: personKey(member), descriptors: entry.descriptors };
    reclaimed++;
  }

  let seeded = 0;
  for (const photo of usable) {
    const member = byId.get(photo.memberId)!;
    if (next[member.id]) continue;
    next[member.id] = { name: personKey(member), descriptors: [photo.descriptor] };
    seeded++;
  }
  return { next, reclaimed, seeded };
}
