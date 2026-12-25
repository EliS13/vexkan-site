import { PHOTO_LIMIT } from "./sheetState";

const LONGEST_SIDE = 1000;

/**
 * Shrinks a photo so it can be saved in the browser beside the answers.
 *
 * Drawing it again also drops what phones hide inside a picture, such as where
 * it was taken. An <img> does the decoding because Safari opens iPhone photos
 * that way that other methods refuse.
 */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !img.naturalWidth) throw new Error("This picture can't be drawn");

    for (const [side, quality] of [[LONGEST_SIDE, 0.7], [LONGEST_SIDE, 0.5], [700, 0.5], [450, 0.4]]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      /* See-through pictures would turn black as a JPEG. */
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= PHOTO_LIMIT) return data;
    }
    throw new Error("This picture is too large");
  } finally {
    URL.revokeObjectURL(url);
  }
}
