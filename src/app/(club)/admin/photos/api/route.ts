import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { parsePhotos } from "@/lib/photos/rules";
import { photosFor } from "@/lib/photos/sitePhotos";
import { getSlot, slots } from "@/lib/photos/slots";
import { readSaved, SAVED_TAG, saveSlot } from "@/lib/photos/store";
import { SIGNUPS_COOKIE, verifySignupsCookie } from "@/lib/signups/session";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

async function signedIn(): Promise<boolean> {
  return verifySignupsCookie((await cookies()).get(SIGNUPS_COOKIE)?.value);
}

/** Every spot, with what it shows now. */
export async function GET() {
  if (!(await signedIn())) return refuse(401, "Enter the passcode.");
  try {
    const saved = await readSaved();
    return NextResponse.json(
      {
        slots: Object.entries(slots).map(([id, { originals, ...slot }]) => ({
          ...slot,
          id,
          photos: photosFor(id, saved),
          changed: Object.hasOwn(saved, id),
          hasOriginals: originals.length > 0,
        })),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error("photos read:", error);
    return refuse(503, "The photos could not be loaded. The photo storage may not be set up yet.");
  }
}

/** Changes one spot: { slot, photos }, with null photos putting the originals back. */
export async function POST(request: Request) {
  if (!(await signedIn())) return refuse(401, "Enter the passcode.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const slot = getSlot(body?.slot);
  if (!body || !slot) return refuse(400, "Unknown spot.");

  const photos = body.photos === null ? null : parsePhotos(body.photos, slot);
  if (typeof photos === "string") return refuse(400, photos);

  try {
    await saveSlot(body.slot as string, photos);
  } catch (error) {
    console.error("photos write:", error);
    return refuse(503, "That change was not saved. Try again in a minute.");
  }

  // Out of date at once, so the next person to open a page gets the new photos.
  revalidateTag(SAVED_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/about");
  revalidatePath("/community");
  revalidatePath("/programs");
  // A pattern has to name the folder's route group too, or it matches nothing.
  revalidatePath("/(club)/programs/[slug]", "page");

  return NextResponse.json(
    { photos: photos ?? slot.originals, changed: photos !== null },
    { headers: NO_STORE },
  );
}
