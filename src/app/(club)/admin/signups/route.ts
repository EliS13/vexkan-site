import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  SIGNUPS_COOKIE,
  checkSignupsPasscode,
  isSignupsAdminConfigured,
  signupsCookie,
  verifySignupsCookie,
} from "@/lib/signups/session";
import { isSignupStatus } from "@/lib/signups/signup";
import { deleteSignup, listSignups, setSignupStatus } from "@/lib/signups/store";
import { targetTitle } from "@/lib/signups/target";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

async function signedIn(): Promise<boolean> {
  return verifySignupsCookie((await cookies()).get(SIGNUPS_COOKIE)?.value);
}

export async function GET() {
  if (!(await signedIn())) return refuse(401, "Enter the passcode.");
  try {
    const signups = (await listSignups())
      .reverse()
      .map((s) => ({ ...s, title: targetTitle(s.kind, s.slug) }));
    return NextResponse.json({ signups }, { headers: NO_STORE });
  } catch (error) {
    console.error("signups read:", error);
    return refuse(503, "The sign-ups could not be loaded.");
  }
}

export async function POST(request: Request) {
  if (!isSignupsAdminConfigured()) return refuse(503, "SIGNUPS_ADMIN_PASSCODE is not set.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return refuse(400, "Expected a JSON body.");

  if (body.action === "unlock") {
    if (!checkSignupsPasscode(body.passcode)) {
      // Slows down anyone working through guesses.
      await new Promise((r) => setTimeout(r, 700));
      return refuse(401, "That passcode is not right.");
    }
    const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
    response.cookies.set(signupsCookie());
    return response;
  }

  if (!(await signedIn())) return refuse(401, "Enter the passcode.");

  if (body.action === "lock") {
    const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
    response.cookies.set({ ...signupsCookie(), value: "", maxAge: 0 });
    return response;
  }

  if (typeof body.id !== "string" || !body.id) return refuse(400, "Unknown sign-up.");
  try {
    if (body.action === "status" && isSignupStatus(body.status)) {
      await setSignupStatus(body.id, body.status);
    } else if (body.action === "delete") {
      await deleteSignup(body.id);
    } else {
      return refuse(400, "Unknown action.");
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error("signups write:", error);
    return refuse(503, "That change was not saved.");
  }
}
