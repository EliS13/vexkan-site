"use client";

import {
  identify,
  distanceToMember,
  planRecovery,
  type MatchResult,
  type PhotoFace,
} from "./matching";
import {
  reconcile,
  adopt,
  saveDescriptors,
  descriptorsFor,
  exportEntries,
  type Person,
} from "./faceStore";

/**
 * Where faces are matched: the home face server, or this device.
 *
 * The home server (face-server/ in this repo) runs on a computer in the house
 * and is reachable only from the home wifi. When this page can reach it, every
 * device in the house — the kiosk iPad, or a laptop somebody brought — matches
 * against the same enrolled faces, and nobody's template is ever copied onto
 * the device asking. When it cannot, the device falls back to whatever it
 * saved itself, which is how the iPad worked before the server existed and how
 * it keeps working on a night the server is switched off.
 *
 * NEXT_PUBLIC_FACE_SERVER_URL turns it on. Public on purpose: the browser is
 * what calls it, and the address is useless outside the house.
 */
export const FACE_SERVER_URL = (process.env.NEXT_PUBLIC_FACE_SERVER_URL ?? "").replace(/\/+$/, "");

export type MatchReply = { results: MatchResult[]; enrolledIds: string[]; orphaned: number };
export type VerifyReply = { enrolled: boolean; distance: number | null };

export type FaceBackend = {
  kind: "home" | "device";
  /** Squares the store against the roster, then identifies each face. Empty list: status only. */
  match(members: Person[], descriptors: number[][]): Promise<MatchReply>;
  /** Distance from a face to one member. A null face only asks whether they are enrolled. */
  verify(members: Person[], memberId: string, descriptor: number[] | null): Promise<VerifyReply>;
  save(member: Person, descriptors: number[][], passcode: string): Promise<void>;
  recover(members: Person[], photos: PhotoFace[], passcode: string): Promise<{ reclaimed: number; seeded: number }>;
};

/* ---------------------------------------------------------------- device */

const device: FaceBackend = {
  kind: "device",
  async match(members, descriptors) {
    const { enrolled, orphaned } = reconcile(members);
    return {
      results: descriptors.map((d) => identify(d, enrolled)),
      enrolledIds: enrolled.map((f) => f.memberId),
      orphaned: orphaned.length,
    };
  },
  async verify(members, memberId, descriptor) {
    reconcile(members);
    const mine = descriptorsFor(memberId);
    if (mine.length === 0) return { enrolled: false, distance: null };
    return {
      enrolled: true,
      distance: descriptor ? distanceToMember(descriptor, { memberId, descriptors: mine }) : null,
    };
  },
  async save(member, descriptors) {
    saveDescriptors(member, descriptors);
  },
  async recover(members, photos) {
    const byId = new Map(members.map((m) => [m.id, m]));
    const { enrolled, orphaned } = reconcile(members);
    const have = new Set(enrolled.map((f) => f.memberId));
    const usable = photos.filter((p) => !have.has(p.memberId));
    const { links } = planRecovery(orphaned, usable);
    const reclaimed = adopt(
      links.flatMap((link) => {
        const member = byId.get(link.memberId);
        return member ? [{ orphanId: link.orphanId, member }] : [];
      }),
    );
    const claimed = new Set(links.map((l) => l.memberId));
    let seeded = 0;
    for (const photo of usable) {
      const member = byId.get(photo.memberId);
      if (!member || claimed.has(photo.memberId)) continue;
      saveDescriptors(member, [photo.descriptor]);
      seeded++;
    }
    return { reclaimed, seeded };
  },
};

/* ---------------------------------------------------------------- home */

/** The roster minus everything the face server has no business seeing: no photos, no hours. */
function slim(members: Person[]): Person[] {
  return members.map(({ id, firstName, lastName }) => ({ id, firstName, lastName }));
}

async function call<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${FACE_SERVER_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    /* Reached a moment ago, gone now: forget it so the next tap re-checks. */
    checked = null;
    throw new Error("The home face server stopped answering. Check it is still running.");
  }
  const reply = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(reply.error ?? `The home face server answered ${res.status}.`);
  return reply as T;
}

/** JSON has no Infinity, so "no match at all" arrives as null. */
function revive(r: MatchResult): MatchResult {
  return { ...r, distance: r.distance ?? Infinity };
}

const home: FaceBackend = {
  kind: "home",
  async match(members, descriptors) {
    const reply = await call<MatchReply>("/match", { members: slim(members), descriptors });
    return { ...reply, results: reply.results.map(revive) };
  },
  verify: (members, memberId, descriptor) =>
    call<VerifyReply>("/verify", { members: slim(members), memberId, descriptor }),
  async save(member, descriptors, passcode) {
    await call("/save", { member: slim([member])[0], descriptors, passcode });
  },
  recover: (members, photos, passcode) =>
    call("/recover", { members: slim(members), photos, passcode }),
};

/* ---------------------------------------------------------------- choosing */

export type HomeStatus =
  | { state: "off" }
  | { state: "unreachable" }
  | { state: "connected"; enrolled: number; canSave: boolean };

let checked: { at: number; status: HomeStatus } | null = null;
/** Long enough that one sign-in is one check, short enough that a server switched on is noticed. */
const RECHECK_MS = 30_000;

/**
 * Whether the home face server is reachable from here, right now.
 *
 * A short timeout, because the answer from off the home wifi is not "no" but
 * silence — the address simply goes nowhere — and the camera screen should not
 * sit on that for the browser's default of a minute or more.
 */
export async function homeStatus(force = false): Promise<HomeStatus> {
  if (!FACE_SERVER_URL) return { state: "off" };
  if (!force && checked && Date.now() - checked.at < RECHECK_MS) return checked.status;
  let status: HomeStatus;
  try {
    const res = await fetch(`${FACE_SERVER_URL}/health`, { signal: AbortSignal.timeout(2500) });
    const body = await res.json();
    status = res.ok && body.ok
      ? { state: "connected", enrolled: Number(body.enrolled) || 0, canSave: !!body.canSave }
      : { state: "unreachable" };
  } catch {
    status = { state: "unreachable" };
  }
  checked = { at: Date.now(), status };
  return status;
}

/** The home server when it answers, this device when it does not. */
export async function faceBackend(): Promise<FaceBackend> {
  return (await homeStatus()).state === "connected" ? home : device;
}

/**
 * Saves a member's enrollment wherever faces are being matched.
 *
 * If the home server is up but refuses (it has no passcode set, say), the
 * faces land on this device instead of being lost, and the error says so —
 * they can be copied up from the admin screen once the server is fixed.
 */
export async function saveEnrollment(member: Person, descriptors: number[][], passcode: string): Promise<string | null> {
  const backend = await faceBackend();
  if (backend.kind === "device") {
    await device.save(member, descriptors, passcode);
    return null;
  }
  try {
    await backend.save(member, descriptors, passcode);
    return null;
  } catch (err) {
    await device.save(member, descriptors, passcode);
    return `Saved on this device only — the home face server refused it (${err instanceof Error ? err.message : "unknown error"}).`;
  }
}

/** Copies every template this device holds up to the home server. Never overwrites what is there. */
export async function uploadDeviceFaces(passcode: string): Promise<{ added: number; skipped: number; total: number }> {
  if (!FACE_SERVER_URL) throw new Error("No home face server is set up.");
  return call("/import", { entries: exportEntries(), passcode });
}

export { deviceFaceCount } from "./faceStore";
