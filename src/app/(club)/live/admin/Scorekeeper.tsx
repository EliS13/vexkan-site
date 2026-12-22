"use client";

import Link from "next/link";
import { useState } from "react";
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
import { MatchTimer, useMatchTimer } from "./MatchTimer";
import { setDraft, useDrafts, type Draft, type SideDraft } from "./drafts";

const API = "/live/admin/api";
const PANEL = { background: "var(--surface)", border: "1px solid var(--line)" };
const PRIMARY = { background: "var(--purple)", color: "#fff" };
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

function Board({ initial, onSignedOut }: { initial: LiveScores | null; onSignedOut: () => void }) {
  const { scores, offline, accept } = useLiveScores(API, initial);
  const drafts = useDrafts();
  const [selected, setSelected] = useState<number | null>(null);
  const { timer, start: startTimer, stop: stopTimer } = useMatchTimer();

  const views = matchViews(scores?.matches ?? []);
  const { playing, next } = nowAndNext(views);
  const suggested = playing ?? next;
  const match = views.find((m) => m.number === selected);

  function open(number: number | null) {
    setSelected(number);
    window.scrollTo(0, 0);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      {offline && (
        <p role="status" className="mb-4 rounded-lg px-4 py-3 text-sm font-medium" style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}>
          {scores ? "Connection lost. Saved scores below may be out of date. Trying again…" : "Saved scores are not loaded yet. Trying…"}
        </p>
      )}

      {timer && (
        <MatchTimer
          key={timer.startedAt}
          timer={timer}
          onStop={stopTimer}
          onRestart={() => startTimer(timer.match)}
        />
      )}

      {match ? (
        <Editor
          key={match.number}
          match={match}
          next={next && next.number !== match.number ? next : null}
          draft={drafts[match.number]}
          accept={accept}
          onSignedOut={onSignedOut}
          open={open}
          timing={timer?.match === match.number}
          startTimer={() => startTimer(match.number)}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-3xl font-semibold">Scorekeeper</h1>
            <Link href="/live" className="py-2 text-sm font-semibold underline underline-offset-4">Public results</Link>
          </div>
          {suggested && (
            <button type="button" onClick={() => open(suggested.number)} className={`mt-5 w-full ${BIG}`} style={PRIMARY}>
              {playing ? "Score" : "Open"} match {suggested.number}: {LIVE_TEAMS[suggested.red]} vs {LIVE_TEAMS[suggested.blue]}
            </button>
          )}
          <h2 className="mt-8 text-xl font-semibold">Pick a match</h2>
          <ol className="mt-3 grid gap-2">
            {views.map((m) => (
              <li key={m.number}>
                <button
                  type="button"
                  onClick={() => open(m.number)}
                  className="flex min-h-16 w-full items-center justify-between gap-3 rounded-lg px-4 py-2 text-left"
                  style={m.status === "playing" ? { ...PANEL, background: "var(--purple-bg)" } : PANEL}
                >
                  <span className="leading-tight">
                    <span className="readout font-semibold">{m.number}. {LIVE_TEAMS[m.red]} vs {LIVE_TEAMS[m.blue]}</span>
                    <span className="readout mt-1 block text-sm" style={{ color: "var(--muted)" }}>{m.time} PM</span>
                  </span>
                  <span className="text-right leading-tight">
                    {m.score ? (
                      <span className="readout text-lg font-semibold">{m.score.red}–{m.score.blue}</span>
                    ) : m.status === "playing" ? (
                      <span className="font-semibold" style={{ color: "var(--purple-text)" }}>Playing</span>
                    ) : (
                      <span className="text-sm" style={{ color: "var(--muted)" }}>Upcoming</span>
                    )}
                    {drafts[m.number] && (
                      <span className="mt-1 block text-xs font-semibold" style={{ color: "var(--amber-text)" }}>Not saved yet</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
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

function Editor({ match, next, draft: unsaved, accept, onSignedOut, open, timing, startTimer }: {
  match: MatchView;
  next: MatchView | null;
  draft: Draft | undefined;
  accept: (scores: LiveScores) => void;
  onSignedOut: () => void;
  open: (match: number | null) => void;
  timing: boolean;
  startTimer: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"clear" | "zero" | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const { number, score } = match;
  const draft: Draft = unsaved ?? { red: sideDraft(score?.sides.red), blue: sideDraft(score?.sides.blue) };
  const red = toSide(draft.red);
  const blue = toSide(draft.blue);

  function edit(alliance: Alliance, side: SideDraft) {
    setDraft(number, { ...draft, [alliance]: side });
    setJustSaved(false);
    setConfirming(null);
  }

  /** The draft is dropped only once the server has confirmed the write. */
  async function act(action: "start" | "stop" | "save" | "clear", extra: object = {}): Promise<boolean> {
    setBusy(action);
    setError(null);
    setConfirming(null);
    setJustSaved(false);
    try {
      accept(await send<LiveScores>({ action, match: number, ...extra }));
      if (action === "save" || action === "clear") setDraft(number, null);
      setBusy(null);
      return true;
    } catch (err) {
      if (err instanceof SignedOut) onSignedOut();
      else {
        const kept = action === "save" ? " Your numbers are still here." : "";
        setError(`${action === "save" ? "Not saved. " : action === "start" ? "The public page was not updated. " : ""}${(err as Error).message}${kept}`);
        setBusy(null);
      }
      return false;
    }
  }

  async function save(zeroConfirmed = false) {
    if (!red || !blue) {
      setError(`Enter a whole number up to 2000 for ${LIVE_TEAMS[!red ? match.red : match.blue]}.`);
      return;
    }
    // Nothing entered at all is far more often a slip than a real 0–0.
    if (!zeroConfirmed && sideTotal(red) === 0 && sideTotal(blue) === 0) {
      setError(null);
      setConfirming("zero");
      return;
    }
    if (await act("save", { red, blue })) setJustSaved(true);
  }

  return (
    <>
      <button type="button" onClick={() => open(null)} className="-ml-2 min-h-11 rounded-lg px-2 font-semibold" style={{ color: "var(--purple-text)" }}>
        ← All matches
      </button>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Match {number}</h1>
          <p className="readout text-sm" style={{ color: "var(--muted)" }}>
            {match.time} PM · {match.status === "final" ? "Final" : match.status === "playing" ? "Playing now" : "Upcoming"}
          </p>
        </div>
        {match.status === "playing" && (
          <button type="button" disabled={busy !== null} onClick={() => act("stop")} className="min-h-11 rounded-lg px-4 text-sm font-semibold" style={PANEL}>
            Undo start
          </button>
        )}
      </div>

      {match.status === "upcoming" && (
        <div className="mt-4 grid gap-2 sm:grid-cols-[2fr_1fr]">
          {/* The timer goes first and does not wait for the server: the robots are ready now. */}
          <button type="button" disabled={busy !== null} onClick={() => { startTimer(); void act("start"); }} className={BIG} style={{ background: "var(--teal)", color: "#fff" }}>
            Start match and 2:00 timer
          </button>
          <button type="button" disabled={busy !== null} onClick={() => act("start")} className="min-h-11 rounded-lg px-4 text-sm font-semibold" style={PANEL}>
            Start without timer
          </button>
        </div>
      )}
      {match.status === "playing" && !timing && (
        <button type="button" onClick={startTimer} className={`mt-4 w-full ${BIG}`} style={{ background: "var(--teal)", color: "#fff" }}>
          Start 2:00 timer
        </button>
      )}

      <fieldset disabled={busy !== null} className="mt-5 grid min-w-0 gap-4">
        <SideEditor alliance="red" team={LIVE_TEAMS[match.red]} side={draft.red} onChange={(s) => edit("red", s)} />
        <SideEditor alliance="blue" team={LIVE_TEAMS[match.blue]} side={draft.blue} onChange={(s) => edit("blue", s)} />
      </fieldset>

      {score && unsaved && (
        <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Published score is {score.red}–{score.blue}. Your changes are not saved.</span>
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
              Saved: {LIVE_TEAMS[match.red]} {score.red}, {LIVE_TEAMS[match.blue]} {score.blue}
            </p>
          )}
        </div>
        {confirming === "zero" ? (
          <Confirm question="Save this match as 0–0?" yes="Yes, save 0–0" no="Go back" onYes={() => save(true)} onNo={() => setConfirming(null)} />
        ) : justSaved && next ? (
          <button type="button" onClick={() => open(next.number)} className={`w-full ${BIG}`} style={PRIMARY}>
            Go to match {next.number}: {LIVE_TEAMS[next.red]} vs {LIVE_TEAMS[next.blue]}
          </button>
        ) : (
          <button type="button" disabled={busy !== null} onClick={() => save()} className={`w-full ${BIG}`} style={PRIMARY}>
            {busy === "save" ? "Saving…" : `Save final ${red ? sideTotal(red) : "?"}–${blue ? sideTotal(blue) : "?"}`}
          </button>
        )}
      </div>

      {score && (
        <div className="mt-6">
          {confirming === "clear" ? (
            <Confirm
              question={`Clear match ${number} (${score.red}–${score.blue})? It goes back to Upcoming and the standings change.`}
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
    </>
  );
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
