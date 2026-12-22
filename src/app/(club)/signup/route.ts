import { after, NextResponse } from "next/server";
import { org } from "@/content/club/org";
import { clientIp } from "@/lib/kiosk/network";
import { deliverSignup, signupsAreConfigured } from "@/lib/signups/deliver";
import { allowSignup } from "@/lib/signups/rateLimit";
import { hasErrors, parseSignup, validateSignup } from "@/lib/signups/signup";
import { createSignup } from "@/lib/signups/store";
import { findTarget } from "@/lib/signups/target";

/**
 * Where the workshop and program forms post. Not under /api, because on
 * localhost that prefix belongs to the kiosk (see next.config.ts).
 */

const REACH_US = `Please email ${org.email} or call ${org.phone}.`;

function refuse(status: number, error: string, fields?: object) {
  return NextResponse.json({ error, fields }, { status });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);

  // A field people never see. Anything that fills it in is a script, and is
  // told it worked so it has no reason to try again.
  if ((body as { website?: unknown } | null)?.website) return NextResponse.json({ ok: true });

  const input = parseSignup(body);
  if (!input) return refuse(400, `That could not be read. ${REACH_US}`);

  const fields = validateSignup(input);
  if (hasErrors(fields)) return refuse(400, "Please check the highlighted fields.", fields);

  const target = findTarget(input.kind, input.slug);
  if (!target) return refuse(404, `That is not on our list any more. ${REACH_US}`);
  if (!target.open) return refuse(409, `Sign-ups for this workshop have closed. ${REACH_US}`);

  if (!signupsAreConfigured()) return refuse(503, `Online sign-up is not ready yet. ${REACH_US}`);
  if (!allowSignup(clientIp(request.headers) ?? "unknown")) {
    return refuse(429, `Too many sign-ups from here just now. Try again in ten minutes. ${REACH_US}`);
  }

  try {
    const signup = await createSignup(input);
    // Saved, so the family can be told now. The email goes out behind them.
    after(() => deliverSignup(signup));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("signup not saved:", error);
    return refuse(503, `We couldn't save that. ${REACH_US}`);
  }
}
