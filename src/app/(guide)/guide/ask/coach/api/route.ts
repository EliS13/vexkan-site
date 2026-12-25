import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { askClaude, coachLines, describe } from "@/lib/coach/ask";
import { parseChat } from "@/lib/coach/chat";
import {
  COACH_COOKIE,
  checkCoachCode,
  coachCookie,
  isCoachOn,
  mayTryCode,
  noteWrongCode,
  verifyCoachCookie,
} from "@/lib/coach/session";
import { takeQuestion } from "@/lib/coach/usage";
import { clientIp } from "@/lib/kiosk/network";

export const dynamic = "force-dynamic";
/* Answers take seconds, but thinking about a hard one can take a while. */
export const maxDuration = 120;

const NO_STORE = { "Cache-Control": "no-store" };
const NOT_WORKING = "The AI coach isn’t working right now. Your question is still in the box, so you can try again soon.";

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

async function unlock(request: Request, code: unknown) {
  const address = clientIp(request.headers) ?? "unknown";
  if (!mayTryCode(address)) return refuse(429, "Too many wrong codes. Wait ten minutes, then try again.");
  if (!checkCoachCode(code)) {
    noteWrongCode(address);
    // Slows down anyone working through guesses.
    await new Promise((r) => setTimeout(r, 700));
    return refuse(401, "That code isn’t right. Check it with your coach.");
  }
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(coachCookie());
  return response;
}

export async function POST(request: Request) {
  if (!isCoachOn()) return refuse(404, "The AI coach is not switched on.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.action === "unlock") return unlock(request, body.code);

  if (!verifyCoachCookie((await cookies()).get(COACH_COOKIE)?.value)) {
    return refuse(401, "Type the code from your coach again.");
  }
  const turns = parseChat(body?.turns);
  if (!turns) return refuse(400, "That chat could not be read. Start a new one.");

  try {
    if (!(await takeQuestion())) {
      return refuse(429, "The AI coach has answered all its questions for today. It starts again tomorrow.");
    }
  } catch (error) {
    // Without a count there is no limit on the bill, so no answer either.
    console.error("ai coach count:", error);
    return refuse(503, NOT_WORKING);
  }

  /* Closing the page or pressing Stop ends the answer, so nobody pays for the rest of it. */
  const leaving = new AbortController();
  request.signal.addEventListener("abort", () => leaving.abort());

  let events: Awaited<ReturnType<typeof askClaude>>;
  try {
    events = await askClaude(turns, leaving.signal);
  } catch (error) {
    console.error("ai coach:", describe(error));
    return refuse(503, NOT_WORKING);
  }

  const lines = coachLines(events);
  const encoder = new TextEncoder();
  const reply = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await lines.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
    cancel() {
      leaving.abort();
    },
  });
  return new Response(reply, {
    headers: { ...NO_STORE, "Content-Type": "application/x-ndjson; charset=utf-8" },
  });
}
