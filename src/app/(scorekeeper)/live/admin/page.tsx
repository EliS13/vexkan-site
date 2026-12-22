import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { LiveScores } from "@/lib/live/scoring";
import { LIVE_COOKIE, isLiveAdminConfigured, verifyLiveCookie } from "@/lib/live/session";
import { readScores } from "@/lib/live/store";
import { Scorekeeper } from "./Scorekeeper";

export const metadata: Metadata = {
  title: "Scorekeeper | VexKan Robotics Club",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ScorekeeperPage() {
  if (!isLiveAdminConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-5 py-16">
        <h1 className="text-3xl font-semibold">Scorekeeper</h1>
        <p className="mt-3">
          This page is closed until <code>LIVE_ADMIN_PASSCODE</code> is set in the site&rsquo;s
          environment variables and the site is redeployed.
        </p>
      </div>
    );
  }

  const unlocked = verifyLiveCookie((await cookies()).get(LIVE_COOKIE)?.value);
  const initial: LiveScores | null = unlocked ? await readScores().catch(() => null) : null;
  return <Scorekeeper initiallyUnlocked={unlocked} initial={initial} />;
}
