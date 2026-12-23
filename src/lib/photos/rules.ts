import type { Photo } from "@/content/club/photos";

/** What a saved photograph must look like. Used by the admin page and the server. */

export const ALT_MAX = 300;
export const CAPTION_MAX = 80;
/** Vercel refuses a request over 4.5 MB. */
export const MAX_BYTES = 4 * 1024 * 1024;

/** Uploaded files are named by the server, so any other name is not one of ours. */
const NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
const PREFIX = "/site-photos/";

export function isPhotoName(name: string): boolean {
  return NAME.test(name);
}

export function photoSrc(name: string): string {
  return PREFIX + name;
}

/** The file behind an uploaded photograph, or null for one that ships with the site. */
export function uploadedName(src: string): string | null {
  if (!src.startsWith(PREFIX)) return null;
  const name = src.slice(PREFIX.length);
  return isPhotoName(name) ? name : null;
}

type Limits = { min: number; max: number; originals: Photo[] };

/** Reads an untrusted list for one spot. A string is the reason it was refused. */
export function parsePhotos(value: unknown, slot: Limits): Photo[] | string {
  if (!Array.isArray(value)) return "That could not be read.";
  if (value.length < slot.min || value.length > slot.max) {
    return slot.min === slot.max
      ? `This spot needs exactly ${slot.min} ${slot.min === 1 ? "photo" : "photos"}.`
      : `This spot takes ${slot.min} to ${slot.max} photos.`;
  }

  const photos: Photo[] = [];
  for (const item of value as unknown[]) {
    const { src, alt, caption = "" } = (item ?? {}) as Record<string, unknown>;
    if (typeof src !== "string" || typeof alt !== "string" || typeof caption !== "string") {
      return "That could not be read.";
    }
    if (!uploadedName(src) && !slot.originals.some((p) => p.src === src)) {
      return "One of those photos is not on the site.";
    }
    if (photos.some((p) => p.src === src)) return "The same photo is in there twice.";
    if (!alt.trim()) return "Every photo needs a description.";
    if (alt.length > ALT_MAX) return `Keep each description under ${ALT_MAX} characters.`;
    if (caption.length > CAPTION_MAX) return `Keep each caption under ${CAPTION_MAX} characters.`;
    photos.push({
      src,
      alt: alt.trim(),
      ...(caption.trim() && { caption: caption.trim() }),
    });
  }
  return photos;
}
