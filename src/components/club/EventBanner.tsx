"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { hostedEvent, hostedEventIsOver } from "@/content/club/hostedEvent";

/*
 * The time check runs in the browser, not at build time: club pages are
 * prerendered, so a server-side check would keep showing the banner after the
 * event until the next deploy. The server snapshot says "not over" so the
 * prerendered HTML always carries the banner and hydration matches.
 */
const subscribe = () => () => {};
const isOverNow = () => hostedEventIsOver();
const isOverOnServer = () => false;

/** A strip above the header announcing the club's next hosted event. */
export function EventBanner() {
  const over = useSyncExternalStore(subscribe, isOverNow, isOverOnServer);
  if (over) return null;

  return (
    <Link
      href={`/#${hostedEvent.anchor}`}
      className="group block text-white"
      style={{ background: "var(--purple)" }}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-5 py-2.5 text-center text-[14.5px] leading-snug">
        <span className="font-bold">Come join us!</span>
        <span>
          {hostedEvent.title} · {hostedEvent.shortDateLabel}, {hostedEvent.timeLabel} · {hostedEvent.venue}
        </span>
        <span className="font-semibold underline decoration-white/60 underline-offset-4 group-hover:decoration-white">
          Details →
        </span>
      </div>
    </Link>
  );
}
