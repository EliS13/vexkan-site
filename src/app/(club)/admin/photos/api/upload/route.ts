import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { MAX_BYTES } from "@/lib/photos/rules";
import { saveFile } from "@/lib/photos/store";
import { SIGNUPS_COOKIE, verifySignupsCookie } from "@/lib/signups/session";

export const dynamic = "force-dynamic";

/** Keeps one JPEG, already resized by the browser. It is not on the site until a spot is saved with it. */
export async function POST(request: Request) {
  if (!verifySignupsCookie((await cookies()).get(SIGNUPS_COOKIE)?.value)) {
    return NextResponse.json({ error: "Enter the passcode." }, { status: 401 });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) {
    return NextResponse.json({ error: "That photo is too big." }, { status: 413 });
  }
  // How every JPEG starts. The name and type a browser sends prove nothing.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return NextResponse.json({ error: "That is not a photo." }, { status: 400 });
  }
  try {
    return NextResponse.json({ src: await saveFile(bytes) });
  } catch (error) {
    console.error("photo upload:", error);
    return NextResponse.json({ error: "That photo was not uploaded. Try again." }, { status: 503 });
  }
}
