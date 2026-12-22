"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIVE_SCHEDULE, LIVE_TEAMS } from "@/content/club/liveEvent";
import { TIMER_S, scheduleSounds, timerAt } from "@/lib/live/timer";

export type RunningTimer = { match: number; startedAt: number };

/** Holds the timer above the match screens, so changing screens never stops it. */
export function useMatchTimer() {
  const [timer, setTimer] = useState<RunningTimer | null>(null);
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
    setTimer({ match, startedAt: Date.now() + lead * 1000 });
  }, [silence]);

  const stop = useCallback(() => {
    silence();
    setTimer(null);
  }, [silence]);

  useEffect(() => silence, [silence]);
  return { timer, start, stop };
}

export function MatchTimer({ timer, onStop, onRestart }: {
  timer: RunningTimer;
  onStop: () => void;
  onRestart: () => void;
}) {
  const [now, setNow] = useState(timer.startedAt);
  const [big, setBig] = useState(false);
  const { phase, text } = timerAt(now - timer.startedAt);
  const match = LIVE_SCHEDULE.find((m) => m.number === timer.match)!;

  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - timer.startedAt > TIMER_S * 1000) clearInterval(tick);
    }, 100);
    return () => clearInterval(tick);
  }, [timer.startedAt]);

  // Keeps the screen from going to sleep mid-match, where the browser allows it.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    navigator.wakeLock?.request("screen").then(
      (l) => { if (gone) void l.release(); else lock = l; },
      () => {},
    );
    return () => { gone = true; void lock?.release(); };
  }, []);

  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);

  const caption = { countdown: "Get ready", running: "Match running", switch: "Switch drivers", done: "Stop" }[phase];
  const background = phase === "switch" ? "var(--teal)" : phase === "done" ? "var(--alliance-red)" : "var(--ink-deep)";
  const button = "min-h-11 rounded-lg px-4 text-sm font-semibold";
  const quiet = { border: "1px solid rgba(255,255,255,0.45)", color: "#fff" };

  return (
    <section
      aria-label={`Timer, match ${timer.match}`}
      className={big
        ? "fixed inset-0 z-[60] flex flex-col items-center justify-center gap-[4vh] p-6 text-center text-white"
        : "mb-5 rounded-xl p-4 text-center text-white"}
      style={{ background }}
    >
      <p className={big ? "text-[clamp(1.25rem,4vw,3rem)] font-semibold" : "font-semibold"}>
        Match {timer.match}: {LIVE_TEAMS[match.red]} vs {LIVE_TEAMS[match.blue]}
      </p>
      <p role="timer" className={`score font-semibold ${big ? "text-[min(34vw,60vh)]" : "my-4 text-7xl"}`}>{text}</p>
      <p role="status" className={big ? "text-[clamp(1.5rem,5vw,4rem)] font-semibold" : "text-lg font-semibold"}>{caption}</p>
      <div className={`flex flex-wrap justify-center gap-2 ${big ? "" : "mt-4"}`}>
        <button type="button" className={button} style={quiet} onClick={() => setBig(!big)}>{big ? "Back to scores" : "Full screen"}</button>
        <button type="button" className={button} style={quiet} onClick={onRestart}>Restart timer</button>
        <button type="button" className={button} style={quiet} onClick={onStop}>{phase === "done" ? "Close timer" : "Stop timer"}</button>
      </div>
    </section>
  );
}
