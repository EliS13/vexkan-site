import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isMatchNumber, parseSide } from "@/lib/live/scoring";
import {
  LIVE_COOKIE,
  checkLivePasscode,
  isLiveAdminConfigured,
  liveCookie,
  verifyLiveCookie,
} from "@/lib/live/session";
import { clearScore, readScores, saveFinal, startMatch, stopMatch } from "@/lib/live/store";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

async function signedIn(): Promise<boolean> {
  return verifyLiveCookie((await cookies()).get(LIVE_COOKIE)?.value);
}

/** The scorekeeper's own copy of the scores, never from the CDN. */
export async function GET() {
  if (!(await signedIn())) return refuse(401, "Enter the passcode again.");
  try {
    return NextResponse.json(await readScores(), { headers: NO_STORE });
  } catch (error) {
    console.error("live admin read:", error);
    return refuse(503, "Scores could not be loaded.");
  }
}

export async function POST(request: Request) {
  if (!isLiveAdminConfigured()) return refuse(503, "LIVE_ADMIN_PASSCODE is not set.");

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return refuse(400, "Expected a JSON body.");
  }

  if (body.action === "unlock") {
    if (!checkLivePasscode(body.passcode)) {
      // Slows down anyone working through guesses.
      await new Promise((r) => setTimeout(r, 700));
      return refuse(401, "That passcode is not right.");
    }
    const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
    response.cookies.set(liveCookie());
    return response;
  }

  if (!(await signedIn())) return refuse(401, "Enter the passcode again.");

  const { action, match } = body;
  if (!isMatchNumber(match)) return refuse(400, "Unknown match.");

  try {
    switch (action) {
      case "start":
        await startMatch(match);
        break;
      case "stop":
        await stopMatch(match);
        break;
      case "clear":
        await clearScore(match);
        break;
      case "save": {
        const red = parseSide(body.red);
        const blue = parseSide(body.blue);
        if (!red || !blue) return refuse(400, "Both teams need a score that is a whole number.");
        await saveFinal(match, red, blue);
        break;
      }
      default:
        return refuse(400, "Unknown action.");
    }
    return NextResponse.json(await readScores(), { headers: NO_STORE });
  } catch (error) {
    console.error("live admin write:", error);
    const message = error instanceof Error ? error.message : "";
    // Our own wording passes through; database detail stays in the logs.
    return message.startsWith("Match ")
      ? refuse(409, message)
      : refuse(503, "The scores database did not answer.");
  }
}
