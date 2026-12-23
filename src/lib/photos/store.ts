import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Photo } from "@/content/club/photos";
import { isSupabaseConfigured, rest } from "@/lib/kiosk/supabaseStore";
import { isPhotoName, photoSrc, uploadedName } from "./rules";

/**
 * Where changed photographs are kept: the club's Supabase, or files under
 * .data when no database is configured, so the page can be tried locally
 * without touching the real one. Server only.
 */

/** The changed spots only, by slot id. */
export type SavedPhotos = Record<string, unknown>;

const BUCKET = "site-photos";
const DIR = path.join(process.cwd(), ".data", "site-photos");
const INDEX = path.join(DIR, "index.json");

/** A file on Vercel is lost between requests, so there only a database counts. */
export function isPhotoStoreConfigured(): boolean {
  return isSupabaseConfigured() || !process.env.VERCEL;
}

function usesDatabase(): boolean {
  if (isSupabaseConfigured()) return true;
  if (process.env.VERCEL) throw new Error("The photo database is not configured.");
  return false;
}

async function ifExists<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function readIndex(): Promise<SavedPhotos> {
  const text = await ifExists(fs.readFile(INDEX, "utf8"));
  return text ? (JSON.parse(text) as SavedPhotos) : {};
}

async function writeIndex(saved: SavedPhotos): Promise<void> {
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(INDEX, JSON.stringify(saved, null, 2), "utf8");
}

export const SAVED_TAG = "site-photos";

type Row = { slot: string; photos: unknown };
const toSaved = (rows: Row[]): SavedPhotos =>
  Object.fromEntries(rows.map((r) => [r.slot, r.photos]));

/**
 * For the public pages. Cached, unlike everything that goes through rest():
 * an uncached read would make every page render again for every visitor.
 */
export async function readSavedCached(): Promise<SavedPhotos> {
  if (!usesDatabase()) return readIndex();
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL)!.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${url}/rest/v1/site_photos?select=slot,photos`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    next: { revalidate: 600, tags: [SAVED_TAG] },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return toSaved((await res.json()) as Row[]);
}

/** For the admin page, which has to see what was saved a moment ago. */
export async function readSaved(): Promise<SavedPhotos> {
  if (!usesDatabase()) return readIndex();
  return toSaved((await rest("site_photos?select=slot,photos")) as Row[]);
}

function files() {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL)!;
  return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(BUCKET);
}

/** Keeps a photograph and answers with the address to show it from. */
export async function saveFile(bytes: Uint8Array): Promise<string> {
  const name = `${randomUUID()}.jpg`;
  if (usesDatabase()) {
    const { error } = await files().upload(name, bytes, { contentType: "image/jpeg" });
    if (error) throw error;
  } else {
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(path.join(DIR, name), bytes);
  }
  return photoSrc(name);
}

export async function readFile(name: string): Promise<Uint8Array | null> {
  if (!isPhotoName(name)) return null;
  if (!usesDatabase()) return ifExists(fs.readFile(path.join(DIR, name)));
  const { data, error } = await files().download(name);
  if (error) {
    // Storage answers a missing file with 400 or 404, depending on its version.
    const status = Number((error as { status?: number }).status);
    if (status === 400 || status === 404) return null;
    throw error;
  }
  return new Uint8Array(await data.arrayBuffer());
}

/** Every uploaded file a set of saved spots uses. */
export function filesIn(saved: SavedPhotos): Set<string> {
  const names = Object.values(saved)
    .flatMap((photos) => (Array.isArray(photos) ? (photos as Partial<Photo>[]) : []))
    .map((p) => uploadedName(p?.src ?? ""));
  return new Set(names.filter((n): n is string => n !== null));
}

/** Deletes files no spot shows any more, so a photograph taken down is really gone. */
async function deleteUnused(before: SavedPhotos, after: SavedPhotos): Promise<void> {
  const kept = filesIn(after);
  const unused = [...filesIn(before)].filter((name) => !kept.has(name));
  if (unused.length === 0) return;
  try {
    if (usesDatabase()) {
      const { error } = await files().remove(unused);
      if (error) throw error;
    } else {
      await Promise.all(unused.map((name) => fs.rm(path.join(DIR, name), { force: true })));
    }
  } catch (error) {
    // The change itself is saved. A leftover private file is worth a log line,
    // not telling the club that their change failed.
    console.error("unused photos not deleted:", unused, error);
  }
}

/** Changes one spot. Null puts its originals back. */
export async function saveSlot(slot: string, photos: Photo[] | null): Promise<void> {
  const before = await readSaved();
  const after = { ...before };
  if (photos) after[slot] = photos;
  else delete after[slot];

  if (!usesDatabase()) {
    await writeIndex(after);
  } else if (photos) {
    await rest("site_photos?on_conflict=slot", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ slot, photos, updated_at: new Date().toISOString() }),
    });
  } else {
    await rest(`site_photos?slot=eq.${encodeURIComponent(slot)}`, { method: "DELETE" });
  }
  await deleteUnused(before, after);
}
