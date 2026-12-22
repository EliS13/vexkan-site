"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TIMER_S, scheduleSounds, timerAt } from "@/lib/live/timer";

export type RunningTimer = { match: number; startedAt: number };

/** The match timer: which match it is for, what it reads, and its sounds. */
export function useMatchTimer() {
  const [timer, setTimer] = useState<RunningTimer | null>(null);
  const [now, setNow] = useState(0);
  const audio = useRef<AudioContext | null>(null);

  const silence = useCallback(() => {
    void audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);

  /** Must be called straight from a click, or the browser refuses to play sound. */
  const start = useCallback((match: number) => {
    silence();
    const lead = 0.1;
    try {
      const ctx = new AudioContext();
      audio.current = ctx;
      void ctx.resume();
      scheduleSounds(ctx, ctx.currentTime + lead);
    } catch {
      // No sound on this device. The clock still runs.
    }
    setNow(Date.now());
    setTimer({ match, startedAt: Date.now() + lead * 1000 });
  }, [silence]);

  const stop = useCallback(() => {
    silence();
    setTimer(null);
  }, [silence]);

  useEffect(() => silence, [silence]);

  useEffect(() => {
    if (!timer) return;
    const tick = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - timer.startedAt > TIMER_S * 1000) clearInterval(tick);
    }, 100);

    // Keeps the screen from going to sleep mid-match, where the browser allows it.
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    navigator.wakeLock?.request("screen").then(
      (l) => { if (gone) void l.release(); else lock = l; },
      () => {},
    );
    return () => {
      clearInterval(tick);
      gone = true;
      void lock?.release();
    };
  }, [timer]);

  return { timer, reading: timer ? timerAt(now - timer.startedAt) : null, start, stop };
}

function onFullscreen(listener: () => void) {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

/**
 * Hides the browser's own bars. The whole page goes full screen rather than the
 * timer alone, so scrolling down still reaches the scoring.
 */
export function useFullscreen() {
  const active = useSyncExternalStore(onFullscreen, () => document.fullscreenElement !== null, () => false);
  const enter = () => {
    // Not available on iPhones, and refused by some browsers. The page still works.
    void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const leave = () => { void document.exitFullscreen?.().catch(() => {}); };
  return { active, enter, leave };
}
