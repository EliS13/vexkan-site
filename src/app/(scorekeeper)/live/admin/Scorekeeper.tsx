"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LEVELS, LIVE_TEAMS } from "@/content/club/liveEvent";
import {
  bagsTotal,
  emptyBags,
  matchViews,
  nowAndNext,
  parseSide,
  sideTotal,
  type Alliance,
  type LiveScores,
  type MatchView,
  type Side,
} from "@/lib/live/scoring";
import { useLiveScores } from "@/lib/live/useLiveScores";
import { useFullscreen, useMatchTimer } from "./MatchTimer";
import { setDraft, useDrafts, type Draft, type SideDraft } from "./drafts";

const API = "/live/admin/api";
const PANEL = { background: "var(--surface)", border: "1px solid var(--line)" };
const PRIMARY = { background: "var(--purple)", color: "#fff" };
const QUIET = "flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold disabled:opacity-50";
const ON_DARK = { border: "1px solid rgba(255,255,255,0.45)", color: "#fff" };
const ON_LIGHT = { background: "#fff", color: "var(--foreground)" };
const BIG = "min-h-14 rounded-lg px-5 text-[17px] font-semibold disabled:opacity-50";

class SignedOut extends Error {}

/** One attempt, no silent retries: a scorekeeper needs to know at once. */
async function send<T>(body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("No connection. Check the wifi and try again.");
  }
  const reply = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.status === 401) throw new SignedOut(reply?.error ?? "Enter the passcode again.");
  if (!res.ok || !reply) throw new Error(reply?.error ?? `The server had a problem (${res.status}).`);
  return reply;
}

export function Scorekeeper({ initiallyUnlocked, initial }: { initiallyUnlocked: boolean; initial: LiveScores | null }) {
  const [unlocked, setUnlocked] = useState(initiallyUnlocked);
  const [notice, setNotice] = useState<string | null>(null);

  if (!unlocked) {
    return <Gate notice={notice} onUnlock={() => { setNotice(null); setUnlocked(true); }} />;
  }
  return (
    <Board
      initial={initial}
      onSignedOut={() => {
        setNotice("Your session ended. Enter the passcode again. The numbers you entered are kept.");
        setUnlocked(false);
      }}
    />
  );
}

function Gate({ notice, onUnlock }: { notice: string | null; onUnlock: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await send({ action: "unlock", passcode });
      onUnlock();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm px-5 py-12">
      <h1 className="text-3xl font-semibold">Scorekeeper</h1>
      {notice && <p className="mt-3">{notice}</p>}
      <label htmlFor="passcode" className="mt-6 block font-medium">Passcode</label>
      <input
        id="passcode"
        type="password"
        autoComplete="current-password"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        className="mt-2 h-14 w-full rounded-lg px-4 text-lg"
        style={PANEL}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || !passcode} className={`mt-4 w-full ${BIG}`} style={PRIMARY}>
        {busy ? "Checking…" : "Open scorekeeper"}
      </button>
    </form>
  );
}

type Action = "start" | "stop" | "save" | "clear";

function Board({ initial, onSignedOut }: { initial: LiveScores | null; onSignedOut: () => void }) {
  const { scores, offline, accept } = useLiveScores(API, initial);
  const drafts = useDrafts();
  const { timer, reading, start: startTimer, stop: stopTimer } = useMatchTimer();
  const fullscreen = useFullscreen();
  const scoring = useRef<HTMLElement>(null);

  // Null follows the event: the match playing now, or else the next one.
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"clear" | "zero" | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const views = matchViews(scores?.matches ?? []);
  const { playing, next } = nowAndNext(views);
  const match = views.find((m) => m.number === chosen) ?? playing ?? next ?? views[0];
  const { number, score } = match;

  // The big screen stays with the match being timed, whatever is being scored below.
  const onStage = views.find((m) => m.number === timer?.match) ?? match;
  const upcoming = views.filter((m) => m.status === "upcoming" && m.number !== onStage.number);
  const queue = [
    ...upcoming.filter((m) => m.number > onStage.number),
    ...upcoming.filter((m) => m.number < onStage.number),
  ];

  const unsaved = drafts[number];
  const draft: Draft = unsaved ?? { red: sideDraft(score?.sides.red), blue: sideDraft(score?.sides.blue) };
  const red = toSide(draft.red);
  const blue = toSide(draft.blue);
  const combined = red && blue ? sideTotal(red) + sideTotal(blue) : null;

  /** Every scroll here is instant: browsers drop smooth ones when the page redraws. */
  function toScoring() {
    scoring.current?.scrollIntoView({ behavior: "instant" });
  }

  function choose(m: MatchView) {
    // Drawn before scrolling, so it lands on the finished layout.
    flushSync(() => {
      setChosen(m.number);
      setError(null);
      setConfirming(null);
      setJustSaved(false);
      if (reading?.phase === "done") stopTimer();
    });
    if (m.status === "final") toScoring();
    else window.scrollTo({ top: 0, behavior: "instant" });
  }

  function edit(alliance: Alliance, side: SideDraft) {
    setChosen(number);
    setDraft(number, { ...draft, [alliance]: side });
    setJustSaved(false);
    setConfirming(null);
  }

  /** The draft is dropped only once the server has confirmed the write. */
  async function act(action: Action, extra: object = {}): Promise<boolean> {
    setChosen(number);
    setBusy(action);
    setError(null);
    setConfirming(null);
    setJustSaved(false);
    try {
      accept(await send<LiveScores>({ action, match: number, ...extra }));
      if (action === "save" || action === "clear") setDraft(number, null);
      return true;
    } catch (err) {
      if (err instanceof SignedOut) {
        onSignedOut();
      } else {
        const before = { save: "Not saved. ", start: "The public page was not updated. ", stop: "", clear: "Not cleared. " }[action];
        setError(`${before}${(err as Error).message}${action === "save" ? " Your numbers are still here." : ""}`);
      }
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function save(zeroConfirmed = false) {
    if (!red || !blue) {
      setError(`Enter a whole number up to 2000 for ${LIVE_TEAMS[!red ? match.red : match.blue]}.`);
      return;
    }
    // Nothing entered at all is far more often a slip than a real zero.
    if (!zeroConfirmed && combined === 0) {
      setError(null);
      setConfirming("zero");
      return;
    }
    if (await act("save", { red, blue })) setJustSaved(true);
  }

  /** The timer goes first and does not wait for the server: the robots are ready now. */
  function begin() {
    startTimer(number);
    window.scrollTo({ top: 0, behavior: "instant" });
    if (window.innerWidth >= 768) fullscreen.enter();
    if (match.status === "upcoming") void act("start");
  }

  const phase = reading?.phase ?? "idle";
  const stage = {
    idle: { background: "var(--ink-deep)", caption: score ? `Final score: ${score.combined} together` : "Ready" },
    countdown: { background: "var(--ink-deep)", caption: "Get ready" },
    running: { background: "var(--ink-deep)", caption: "Match running" },
    switch: { background: "var(--teal)", caption: "Switch drivers" },
    done: { background: "var(--alliance-red)", caption: "Stop" },
  }[phase];

  return (
    <>
      {offline && (
        <p role="status" className="fixed inset-x-0 top-0 z-50 px-4 py-2 text-center text-sm font-medium" style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}>
          {scores ? "Connection lost. Saved scores may be out of date. Trying again…" : "Saved scores are not loaded yet. Trying…"}
        </p>
      )}

      <section aria-label="Match timer" className="flex min-h-dvh flex-col gap-4 p-4 text-white sm:p-6" style={{ background: stage.background }}>
        <div className="flex items-center justify-between gap-3 text-sm">
          <h1 className="text-lg font-semibold" style={{ color: "#fff" }}>Scorekeeper</h1>
          <div className="flex gap-2">
            <Link href="/live" target="_blank" className={QUIET} style={ON_DARK}>Public results</Link>
            <button type="button" className={`${QUIET} hidden md:block`} style={ON_DARK} onClick={fullscreen.active ? fullscreen.leave : fullscreen.enter}>
              {fullscreen.active ? "Exit full screen" : "Full screen"}
            </button>
          </div>
        </div>

        <div className="grid flex-1 gap-6 lg:grid-cols-[1fr_minmax(17rem,24vw)]">
          <div className="flex flex-col items-center justify-center gap-[2.5vh] text-center">
            <p className="readout text-lg sm:text-2xl">Match {onStage.number} · {onStage.time} PM</p>
            <p className="flex flex-wrap items-center justify-center gap-3 text-2xl sm:text-4xl">
              <TeamPlate match={onStage} alliance="red" />
              <span className="text-lg sm:text-2xl">with</span>
              <TeamPlate match={onStage} alliance="blue" />
            </p>
            <p role="timer" className="score text-[min(30vw,38vh)] font-semibold lg:text-[min(23vw,42vh)]">{reading?.text ?? "2:00"}</p>
            <p role="status" className="text-2xl font-semibold sm:text-4xl">{stage.caption}</p>

            <div className="flex flex-wrap justify-center gap-3">
              {timer ? (
                <>
                  {phase === "done" && <button type="button" className={BIG} style={ON_LIGHT} onClick={toScoring}>Enter scores</button>}
                  <button type="button" className={QUIET} style={ON_DARK} onClick={() => startTimer(timer.match)}>Restart timer</button>
                  <button type="button" className={QUIET} style={ON_DARK} onClick={stopTimer}>{phase === "done" ? "Close timer" : "Stop timer"}</button>
                </>
              ) : score ? (
                next && <button type="button" className={BIG} style={PRIMARY} onClick={() => choose(next)}>Go to match {next.number}</button>
              ) : (
                <>
                  <button type="button" disabled={busy !== null} className={`${BIG} sm:min-h-16 sm:px-10 sm:text-2xl`} style={{ background: "var(--teal)", color: "#fff" }} onClick={begin}>
                    {match.status === "playing" ? "Start timer" : `Start match ${number}`}
                  </button>
                  {match.status === "playing" ? (
                    <button type="button" disabled={busy !== null} className={QUIET} style={ON_DARK} onClick={() => act("stop")}>Undo start</button>
                  ) : (
                    <button type="button" disabled={busy !== null} className={QUIET} style={ON_DARK} onClick={() => act("start")}>Start without timer</button>
                  )}
                </>
              )}
            </div>
            {error && <ErrorNote>{error}</ErrorNote>}
          </div>

          <aside aria-label="Next matches" className="self-center rounded-xl p-4 sm:p-5" style={{ background: "rgba(255,255,255,0.1)" }}>
            <h2 className="text-xl font-semibold" style={{ color: "#fff" }}>Next matches</h2>
            {queue.length === 0 && <p className="mt-2">No more matches.</p>}
            <ol className="mt-3 grid gap-2">
              {queue.slice(0, 6).map((m, i) => (
                <li key={m.number} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${i > 2 ? "max-lg:hidden" : ""}`} style={{ background: "rgba(255,255,255,0.1)" }}>
                  <span className="readout leading-tight">
                    <span className="block text-lg font-semibold">{m.number}</span>
                    <span className="text-sm">{m.time}</span>
                  </span>
                  <span className="flex items-center gap-2 text-lg">
                    <TeamPlate match={m} alliance="red" />
                    <TeamPlate match={m} alliance="blue" />
                  </span>
                </li>
              ))}
            </ol>
          </aside>
        </div>

        <button type="button" onClick={toScoring} className="mx-auto min-h-11 rounded-lg px-4 font-semibold">
          Scoring and all matches ↓
        </button>
      </section>

      <section ref={scoring} aria-label="Scoring" className="mx-auto grid max-w-7xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-3xl font-semibold">Score match {number}</h2>
              <p className="readout text-sm" style={{ color: "var(--muted)" }}>
                {match.time} PM · {score ? "Final" : match.status === "playing" ? "Playing now" : "Upcoming"}
              </p>
            </div>
            {/* Follows the clock down here while the timer is off screen. */}
            {reading && (
              <p className="score rounded-lg px-4 py-3 text-3xl font-semibold text-white" style={{ background: stage.background }}>{reading.text}</p>
            )}
          </div>

          <fieldset disabled={busy !== null} className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">
            <SideEditor alliance="red" team={LIVE_TEAMS[match.red]} side={draft.red} onChange={(s) => edit("red", s)} />
            <SideEditor alliance="blue" team={LIVE_TEAMS[match.blue]} side={draft.blue} onChange={(s) => edit("blue", s)} />
          </fieldset>

          {score && unsaved && (
            <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>The published score is {score.combined}. Your changes are not saved.</span>
              <button type="button" onClick={() => setDraft(number, null)} className="min-h-11 rounded-lg px-4 font-semibold" style={PANEL}>
                Undo changes
              </button>
            </p>
          )}

          {/* Above the back-to-top button, which would otherwise sit on Save. */}
          <div className="sticky bottom-0 z-50 -mx-4 mt-5 border-t px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" style={{ background: "var(--background)", borderColor: "var(--line)" }}>
            <div aria-live="polite">
              {error && <ErrorNote>{error}</ErrorNote>}
              {justSaved && score && (
                <p className="mb-3 rounded-lg px-4 py-3 font-medium" style={{ background: "var(--teal-bg)", color: "var(--teal-text)" }}>
                  Saved: {score.combined} points for {LIVE_TEAMS[match.red]} and {LIVE_TEAMS[match.blue]}
                </p>
              )}
            </div>
            <p className="mb-3 flex items-baseline justify-between gap-3">
              <span className="font-semibold">Combined score</span>
              <span className="readout">
                {red ? sideTotal(red) : "?"} + {blue ? sideTotal(blue) : "?"} = <strong className="text-3xl">{combined ?? "?"}</strong>
              </span>
            </p>
            {confirming === "zero" ? (
              <Confirm question="Save this match with 0 points?" yes="Yes, save 0" no="Go back" onYes={() => save(true)} onNo={() => setConfirming(null)} />
            ) : justSaved && next ? (
              <button type="button" onClick={() => choose(next)} className={`w-full ${BIG}`} style={PRIMARY}>
                Go to match {next.number}: {LIVE_TEAMS[next.red]} with {LIVE_TEAMS[next.blue]}
              </button>
            ) : (
              <button type="button" disabled={busy !== null} onClick={() => save()} className={`w-full ${BIG}`} style={PRIMARY}>
                {busy === "save" ? "Saving…" : `Save final ${combined ?? ""}`}
              </button>
            )}
          </div>

          {score && (
            <div className="mt-6">
              {confirming === "clear" ? (
                <Confirm
                  question={`Clear match ${number} (${score.combined} points)? It goes back to Upcoming and the standings change.`}
                  yes="Yes, clear it"
                  no="Keep it"
                  onYes={() => act("clear")}
                  onNo={() => setConfirming(null)}
                />
              ) : (
                <button type="button" disabled={busy !== null} onClick={() => setConfirming("clear")} className={`w-full ${BIG}`} style={{ ...PANEL, color: "var(--alliance-red)" }}>
                  {busy === "clear" ? "Clearing…" : "Clear score"}
                </button>
              )}
            </div>
          )}
        </div>

        <aside aria-label="All matches">
          <h2 className="text-xl font-semibold">All matches</h2>
          <ol className="mt-3 grid gap-1.5">
            {views.map((m) => (
              <li key={m.number}>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => choose(m)}
                  aria-current={m.number === number ? "true" : undefined}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-left"
                  style={{ ...PANEL, ...(m.number === number && { border: "1px solid var(--purple)", background: "var(--purple-bg)" }) }}
                >
                  <span className="readout leading-tight">
                    <span className="font-semibold">{m.number}. {LIVE_TEAMS[m.red]} with {LIVE_TEAMS[m.blue]}</span>
                    <span className="block text-sm" style={{ color: "var(--muted)" }}>{m.time} PM</span>
                  </span>
                  <span className="text-right text-sm leading-tight">
                    {m.score ? <span className="readout text-lg font-semibold">{m.score.combined}</span> : m.status === "playing" ? "Playing" : "Upcoming"}
                    {drafts[m.number] && <span className="block text-xs font-semibold" style={{ color: "var(--amber-text)" }}>Not saved yet</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </aside>
      </section>
    </>
  );
}

function TeamPlate({ match, alliance }: { match: MatchView; alliance: Alliance }) {
  return (
    <span className="readout rounded-lg border border-white/50 px-[0.6em] py-[0.25em] font-semibold leading-tight text-white" style={{ background: `var(--alliance-${alliance})` }}>
      <span className="sr-only">{alliance === "red" ? "Red" : "Blue"} </span>{LIVE_TEAMS[match[alliance]]}
    </span>
  );
}

function sideDraft(side: Side | undefined): SideDraft {
  if (!side) return { mode: "bags", bags: emptyBags(), total: "" };
  return "bags" in side
    ? { mode: "bags", bags: side.bags, total: "" }
    : { mode: "total", bags: emptyBags(), total: String(side.total) };
}

/** What would be saved, or null while a typed total is missing or not a number. */
function toSide(draft: SideDraft): Side | null {
  if (draft.mode === "bags") return parseSide({ bags: draft.bags });
  return /^\d+$/.test(draft.total) ? parseSide({ total: Number(draft.total) }) : null;
}

function SideEditor({ alliance, team, side, onChange }: {
  alliance: Alliance;
  team: string;
  side: SideDraft;
  onChange: (side: SideDraft) => void;
}) {
  const total = side.mode === "bags" ? bagsTotal(side.bags) : side.total || "–";
  const step = "grid h-14 w-16 shrink-0 place-items-center rounded-lg text-3xl font-semibold leading-none select-none touch-manipulation disabled:opacity-40";

  return (
    <section aria-label={`${team}, ${alliance}`} className="overflow-hidden rounded-xl" style={PANEL}>
      <div className="flex items-center justify-between px-4 py-3 text-white" style={{ background: `var(--alliance-${alliance})` }}>
        <p className="text-xl font-semibold"><span className="readout">{team}</span> <span className="text-sm font-medium">{alliance === "red" ? "Red" : "Blue"}</span></p>
        <p className="score text-4xl font-semibold" aria-live="polite" aria-label={`${team} total ${total}`}>{total}</p>
      </div>

      <div className="p-3">
        {side.mode === "bags" ? (
          <ul className="grid gap-2">
            {LEVELS.map((l) => {
              const count = side.bags[l.key];
              const set = (n: number) => onChange({ ...side, bags: { ...side.bags, [l.key]: n } });
              return (
                <li key={l.key} className="flex items-center justify-between gap-2">
                  <span className="pl-1 leading-tight">
                    <span className="font-semibold">{l.label}</span>
                    <span className="block text-sm" style={{ color: "var(--muted)" }}>{l.points} pt{l.points === 1 ? "" : "s"}</span>
                  </span>
                  <span className="flex items-center">
                    <button type="button" className={step} style={{ background: "var(--neutral-bg)" }} disabled={count === 0} onClick={() => set(count - 1)} aria-label={`${team} ${l.label}, one less`}>−</button>
                    <span className="score w-14 text-center text-3xl font-semibold" aria-live="polite">{count}</span>
                    <button type="button" className={`${step} text-white`} style={{ background: `var(--alliance-${alliance})` }} disabled={count >= 200} onClick={() => set(count + 1)} aria-label={`${team} ${l.label}, one more`}>+</button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <label className="flex items-center justify-between gap-3">
            <span className="pl-1 font-semibold">Final total</span>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              value={side.total}
              onChange={(e) => onChange({ ...side, total: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              aria-label={`${team} final total`}
              className="score h-16 w-36 rounded-lg px-4 text-center text-3xl font-semibold"
              style={{ border: "1px solid var(--muted)" }}
            />
          </label>
        )}
        <button
          type="button"
          onClick={() => onChange({ ...side, mode: side.mode === "bags" ? "total" : "bags" })}
          className="mt-2 min-h-11 w-full rounded-lg px-3 text-sm font-semibold underline underline-offset-4"
        >
          {side.mode === "bags" ? "Type the final total instead" : "Count bean bags instead"}
        </button>
      </div>
    </section>
  );
}

function Confirm({ question, yes, no, onYes, onNo }: { question: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alertdialog" aria-label={question} className="rounded-xl p-4" style={{ background: "var(--amber-bg)" }}>
      <p className="font-medium">{question}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={onNo} className={BIG} style={PANEL}>{no}</button>
        <button type="button" onClick={onYes} className={BIG} style={{ background: "var(--alliance-red)", color: "#fff" }}>{yes}</button>
      </div>
    </div>
  );
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="my-3 rounded-lg px-4 py-3 font-medium" style={{ background: "var(--alliance-red-bg)", color: "var(--alliance-red)" }}>
      {children}
    </p>
  );
}
