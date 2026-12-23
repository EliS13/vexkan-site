import type { Photo } from "@/content/club/photos";
import { parsePhotos } from "./rules";
import { getSlot, type SlotId } from "./slots";
import { readSavedCached, type SavedPhotos } from "./store";

/** What a spot shows: the club's own choice if there is a usable one, or the originals. */
export function photosFor(id: string, saved: SavedPhotos): Photo[] {
  const slot = getSlot(id);
  if (!slot) return [];
  const chosen = Object.hasOwn(saved, id) ? parsePhotos(saved[id], slot) : null;
  return Array.isArray(chosen) ? chosen : slot.originals;
}

/**
 * The photographs for a page: `const photos = await sitePhotos()`, then
 * `photos("home-hero")`. Never throws, because a page with its original
 * photographs is better than no page.
 */
export async function sitePhotos(): Promise<(id: SlotId) => Photo[]> {
  let saved: SavedPhotos = {};
  try {
    saved = await readSavedCached();
  } catch (error) {
    console.error("site photos not read, showing the originals:", error);
  }
  return (id) => photosFor(id, saved);
}
