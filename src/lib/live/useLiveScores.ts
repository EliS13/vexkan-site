"use client";

import { useCallback, useEffect, useState } from "react";
import type { LiveScores } from "./scoring";

const POLL_MS = 5000;
const TIMEOUT_MS = 8000;

/**
 * Keeps a page's scores current by asking again every few seconds.
 *
 * On a failure the last scores stay exactly where they are and `offline` turns
 * true. Coming back to the tab or back online asks straight away, because
 * phones stop timers while the screen is off.
 */
export function useLiveScores(url: string, initial: LiveScores | null) {
  const [scores, setScores] = useState(initial);
  const [offline, setOffline] = useState(initial === null);

  /** Ignores anything older than what is showing, such as a slow poll. */
  const accept = useCallback((next: LiveScores) => {
    setScores((current) => (current && next.now < current.now ? current : next));
    setOffline(false);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let current: AbortController | null = null;

    async function poll() {
      clearTimeout(timer);
      current?.abort();
      const mine = (current = new AbortController());
      const timeout = setTimeout(() => mine.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(url, { cache: "no-store", signal: mine.signal });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as LiveScores;
        if (current === mine) accept(next);
      } catch {
        if (current === mine) setOffline(true);
      } finally {
        clearTimeout(timeout);
        if (current === mine) timer = setTimeout(poll, POLL_MS);
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    timer = setTimeout(poll, initial ? POLL_MS : 0);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", poll);
    return () => {
      clearTimeout(timer);
      current?.abort();
      current = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", poll);
    };
    // `initial` only seeds the first render; a new one must not restart polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, accept]);

  return { scores, offline, accept };
}

/**
 * "3:14:05 PM" in Calgary. Worked out by hand because Alberta moved to UTC−6
 * all year in 2026, and phones and servers with older timezone data are still
 * an hour out for America/Edmonton.
 */
export function clubClock(ms: number): string {
  const d = new Date(ms - 6 * 3_600_000);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} ${h < 12 ? "AM" : "PM"}`;
}
