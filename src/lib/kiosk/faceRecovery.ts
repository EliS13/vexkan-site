"use client";

import { detectOne } from "./face";

/**
 * Putting orphaned face templates back on the right people.
 *
 * When the roster was rebuilt in Postgres every member came back with a new
 * id, and the templates on the iPad are keyed by the old one. From version 2
 * of the store a name travels with the descriptors and the repair is exact,
 * but the templates saved before that have nothing to match on but the faces
 * themselves — and re-enrolling a whole club is five captures a head.
 *
 * There is one thing left that ties a member to their face: the photograph
 * taken when they signed up, which lives on their row and is not a biometric
 * template but a picture. Reading a descriptor out of that photo gives a
 * known-good sample of each member, and the orphaned templates can be matched
 * against it with the same rules that match a face at the camera.
 */

/*
 * The decision itself lives in matching.ts, beside the rules it leans on, so
 * the home face server can run exactly the same refusals without loading the
 * face engine. Re-exported here so nothing that already imported it moves.
 */
export { planRecovery, type Orphan, type PhotoFace, type Link } from "./matching";

/**
 * A face descriptor read from a member's sign-up photograph.
 *
 * The photo is a data: URL on the member's row, so this never leaves the
 * device and no cross-origin canvas rules apply. Returns null when the picture
 * has no readable face in it — an old crop, or one taken too dark — and the
 * caller treats that member as simply not recoverable this way.
 */
export async function descriptorFromPhoto(photoUrl: string): Promise<number[] | null> {
  const image = await loadImage(photoUrl);
  if (!image) return null;
  try {
    /*
     * allowEdge because a sign-up photo is already cropped tight to the face,
     * so every one of them touches the frame's edge by definition.
     */
    const { face } = await detectOne(image, { allowEdge: true });
    return face ? face.descriptor : null;
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
