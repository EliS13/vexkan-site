import { NextResponse } from "next/server";
import { readScores } from "@/lib/live/store";

export const dynamic = "force-dynamic";

/**
 * What the public page polls. Shared by Vercel's CDN for two seconds, so a gym
 * full of phones is one database read every couple of seconds, not hundreds.
 */
export async function GET() {
  try {
    return NextResponse.json(await readScores(), {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=2" },
    });
  } catch (error) {
    console.error("live scores:", error);
    return NextResponse.json(
      { error: "Scores could not be loaded." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
