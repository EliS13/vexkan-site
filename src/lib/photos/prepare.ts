import { MAX_BYTES } from "./rules";

/**
 * Gets a photograph ready to upload, in the browser: turned the right way up,
 * no bigger than the site ever shows it, and saved again as a plain JPEG.
 *
 * Saving it again is also what removes the location a phone writes into its
 * photographs, which matters on a site full of children.
 */
const MAX_EDGE = 2200;

export async function preparePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(
      /\.hei[cf]$/i.test(file.name)
        ? `${file.name} is an iPhone photo this browser can't open. Use Safari, or save it as a JPEG first.`
        : `${file.name} couldn't be opened as a photo.`,
    );
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare photos.");
  // Flatten onto white, otherwise a transparent PNG turns black as a JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error(`${file.name} is too detailed to upload. Try a smaller copy.`);
}
