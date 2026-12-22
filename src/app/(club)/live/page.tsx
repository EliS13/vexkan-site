import type { Metadata } from "next";
import { hostedEvent } from "@/content/club/hostedEvent";
import type { LiveScores } from "@/lib/live/scoring";
import { readScores } from "@/lib/live/store";
import { LiveResults } from "./LiveResults";

export const metadata: Metadata = {
  title: "Live results | VexKan Robotics Club",
  description: `Live scores and standings for the ${hostedEvent.title}, ${hostedEvent.dateLabel}.`,
};

export const dynamic = "force-dynamic";

export default async function LivePage() {
  // A database hiccup should still show the schedule; the page keeps retrying.
  const initial: LiveScores | null = await readScores().catch((error) => {
    console.error("live page:", error);
    return null;
  });

  return <LiveResults initial={initial} />;
}
