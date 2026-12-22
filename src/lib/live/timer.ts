/**
 * The match timer, the same as the one in the tournament slides: a three second
 * countdown, two minutes, bells at 1:05 and 0:55 with a green screen between
 * them for changing drivers, then the buzzer.
 */
const COUNTDOWN_S = 3;
const MATCH_S = 120;
const BELLS_S = [65, 55] as const;
/** Countdown plus match. */
export const TIMER_S = COUNTDOWN_S + MATCH_S;

export type TimerPhase = "countdown" | "running" | "switch" | "done";

export function timerAt(elapsedMs: number): { phase: TimerPhase; text: string } {
  const left = TIMER_S * 1000 - Math.max(0, elapsedMs);
  if (left <= 0) return { phase: "done", text: "0:00" };

  const seconds = Math.ceil(left / 1000);
  if (left > MATCH_S * 1000) return { phase: "countdown", text: String(seconds - MATCH_S) };

  const switching = left <= BELLS_S[0] * 1000 && left > BELLS_S[1] * 1000;
  return {
    phase: switching ? "switch" : "running",
    text: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
  };
}

function tone(ctx: AudioContext, at: number, seconds: number, hz: number, type: OscillatorType, volume: number, ring = false) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  // A bell fades from the moment it is struck. Everything else holds, then stops.
  if (!ring) gain.gain.setValueAtTime(volume, at + seconds - 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

/**
 * Books every sound at once on the audio clock, so the bells ring on time even
 * if the browser slows the page down in a background tab. Closing `ctx` is what
 * silences them.
 */
export function scheduleSounds(ctx: AudioContext, start: number) {
  for (let i = 0; i < COUNTDOWN_S; i++) tone(ctx, start + i, 0.18, 660, "sine", 0.5);
  tone(ctx, start + COUNTDOWN_S, 0.7, 1320, "sine", 0.6);

  for (const bell of BELLS_S) {
    const at = start + TIMER_S - bell;
    [[880, 0.4], [1760, 0.2], [2430, 0.12]].forEach(([hz, volume]) => tone(ctx, at, 1.8, hz, "sine", volume, true));
  }

  const end = start + TIMER_S;
  tone(ctx, end, 1.8, 185, "sawtooth", 0.35);
  tone(ctx, end, 1.8, 233, "square", 0.2);
}
