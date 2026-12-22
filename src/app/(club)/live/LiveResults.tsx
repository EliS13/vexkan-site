"use client";

import { useEffect, useRef, useState } from "react";
import { hostedEvent } from "@/content/club/hostedEvent";
import { LEVELS, LIVE_TEAMS, type TeamKey } from "@/content/club/liveEvent";
import {
  eventStats,
  matchViews,
  nowAndNext,
  standings,
  type Alliance,
  type LiveScores,
  type MatchView,
  type Standing,
} from "@/lib/live/scoring";
import { clubClock, useLiveScores } from "@/lib/live/useLiveScores";

const PANEL = { background: "var(--surface)", border: "1px solid var(--line)" };

/** The public results page. Team numbers only: no student names or photos, ever. */
export function LiveResults({ initial }: { initial: LiveScores | null }) {
  const { scores, offline } = useLiveScores("/live/scores", initial);
  const [openTeam, setOpenTeam] = useState<TeamKey | null>(null);

  const views = matchViews(scores?.matches ?? []);
  const table = standings(views);
  const { playing, next } = nowAndNext(views);
  const stats = eventStats(views);
  const finished = views.filter((m) => m.status === "final").length;
  const open = table.find((t) => t.key === openTeam) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-12">
      <p className="eyebrow" style={{ color: "var(--purple-text)" }}>{hostedEvent.title}</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Live results</h1>

      <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
        {scores ? <>Last updated <span className="readout">{clubClock(scores.now)}</span></> : "Loading scores…"}
      </p>
      <div role="status">
        {offline && (
          <p
            className="mt-3 rounded-lg px-4 py-3 text-sm font-medium"
            style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
          >
            {scores
              ? "Connection lost. These are the last scores we received. Trying again…"
              : "Scores could not be loaded yet. Trying again…"}
          </p>
        )}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <FieldCard
          label="Playing now"
          match={playing}
          live
          onTeam={setOpenTeam}
          empty={finished === views.length ? "All matches are finished." : "No match on the field right now."}
        />
        <FieldCard
          label="Next match"
          match={next}
          onTeam={setOpenTeam}
          empty={playing ? "This is the last match." : "No more matches."}
        />
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="grid gap-10">
          <section aria-labelledby="standings">
            <h2 id="standings" className="text-2xl font-semibold">Standings</h2>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              Most wins first, then total points. Tap a team for details.
            </p>
            <StandingsTable table={table} started={finished > 0} onTeam={setOpenTeam} />
          </section>

          <section aria-labelledby="stats">
            <h2 id="stats" className="text-2xl font-semibold">Event stats</h2>
            <dl className="mt-4 grid gap-px overflow-hidden rounded-xl sm:grid-cols-3" style={{ background: "var(--line)", border: "1px solid var(--line)" }}>
              <Stat
                label="Highest score"
                value={stats.highest[0]?.score}
                sub={stats.highest.map((h) => `${LIVE_TEAMS[h.team]} in match ${h.match}`).join(", ")}
              />
              <Stat
                label="Closest match"
                value={stats.closest[0] && (stats.closest[0].margin === 0 ? "Tie" : `${stats.closest[0].margin} pt${stats.closest[0].margin === 1 ? "" : "s"}`)}
                sub={stats.closest
                  .map(({ view }) => `Match ${view.number}: ${LIVE_TEAMS[view.red]} ${view.score!.red}–${view.score!.blue} ${LIVE_TEAMS[view.blue]}`)
                  .join(", ")}
              />
              <Stat
                label="Bean bags scored"
                value={finished > 0 ? stats.bags : undefined}
                sub={stats.uncounted > 0 ? `Not counting ${stats.uncounted} team score${stats.uncounted === 1 ? "" : "s"} entered as a total only` : ""}
              />
            </dl>
          </section>
        </div>

        <section aria-labelledby="matches">
          <h2 id="matches" className="text-2xl font-semibold">Matches</h2>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>All times PM. {finished} of {views.length} played.</p>
          <ol className="mt-4 overflow-hidden rounded-xl" style={PANEL}>
            {views.map((m) => <MatchRow key={m.number} match={m} onTeam={setOpenTeam} />)}
          </ol>
        </section>
      </div>

      {open && (
        <TeamDialog team={open} views={views} started={finished > 0} onClose={() => setOpenTeam(null)} />
      )}
    </div>
  );
}

function FieldCard({ label, match, empty, live = false, onTeam }: {
  label: string;
  match: MatchView | null;
  empty: string;
  live?: boolean;
  onTeam: (team: TeamKey) => void;
}) {
  const lit = live && match !== null;
  return (
    <section
      aria-label={label}
      className={`rounded-xl p-5 ${lit ? "band-dark" : ""}`}
      style={lit ? undefined : PANEL}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="eyebrow" style={lit ? undefined : { color: "var(--muted)" }}>{label}</p>
        {match && <p className="readout text-sm">Match {match.number} · {match.time} PM</p>}
      </div>
      {match ? (
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <TeamPlate team={match.red} alliance="red" onTeam={onTeam} />
          <span className="text-sm" style={{ opacity: 0.7 }}>vs</span>
          <TeamPlate team={match.blue} alliance="blue" onTeam={onTeam} />
        </div>
      ) : (
        <p className="mt-3 flex min-h-16 items-center" style={{ color: "var(--ink-body)" }}>{empty}</p>
      )}
    </section>
  );
}

function TeamPlate({ team, alliance, onTeam }: { team: TeamKey; alliance: Alliance; onTeam: (team: TeamKey) => void }) {
  return (
    <button
      type="button"
      onClick={() => onTeam(team)}
      className="rounded-lg px-2 py-3 text-center text-white"
      style={{ background: `var(--alliance-${alliance})` }}
    >
      <span className="score block text-2xl font-semibold sm:text-3xl">{LIVE_TEAMS[team]}</span>
      <span className="mt-2 block text-xs font-medium">{alliance === "red" ? "Red" : "Blue"}</span>
    </button>
  );
}

function StandingsTable({ table, started, onTeam }: { table: Standing[]; started: boolean; onTeam: (team: TeamKey) => void }) {
  const columns = [
    ["Played", "P"], ["Wins", "W"], ["Losses", "L"], ["Ties", "T"], ["Points", "Pts"],
  ];
  return (
    <div className="mt-4 overflow-hidden rounded-xl" style={PANEL}>
      <table className="w-full text-center text-[15px]">
        <thead>
          <tr style={{ background: "var(--neutral-bg)", color: "var(--neutral-text)" }}>
            <th scope="col" className="eyebrow py-3 pl-3 pr-1"><span className="sr-only">Rank</span><span aria-hidden="true">#</span></th>
            <th scope="col" className="eyebrow px-2 py-3 text-left">Team</th>
            {columns.map(([full, short]) => (
              <th key={full} scope="col" className="eyebrow px-1 py-3">
                <span className="sr-only sm:not-sr-only">{full}</span>
                <span aria-hidden="true" className="sm:hidden">{short}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.map((t) => (
            <tr key={t.key} style={{ borderTop: "1px solid var(--line)" }}>
              <td className="readout pl-3 pr-1 font-semibold">{started ? t.rank : "–"}</td>
              <th scope="row" className="text-left font-normal">
                <TeamLink team={t.key} onTeam={onTeam} className="px-2 py-3" />
              </th>
              <td className="readout px-1">{t.played}</td>
              <td className="readout px-1 font-semibold">{t.wins}</td>
              <td className="readout px-1">{t.losses}</td>
              <td className="readout px-1">{t.ties}</td>
              <td className="readout px-1 pr-2 font-semibold">{t.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeamLink({ team, onTeam, className = "" }: { team: TeamKey; onTeam: (team: TeamKey) => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => onTeam(team)}
      className={`readout font-semibold underline decoration-1 underline-offset-4 ${className}`}
      style={{ textDecorationColor: "color-mix(in srgb, currentColor 35%, transparent)" }}
    >
      {LIVE_TEAMS[team]}
    </button>
  );
}

function MatchRow({ match, onTeam }: { match: MatchView; onTeam: (team: TeamKey) => void }) {
  const { score } = match;
  return (
    <li
      className="grid grid-cols-[3.25rem_1fr] items-center gap-2 px-3 py-2 not-first:border-t"
      style={{ borderColor: "var(--line)", background: match.status === "playing" ? "var(--purple-bg)" : undefined }}
    >
      <div className="leading-tight">
        <p className="readout font-semibold"><span className="sr-only">Match </span>{match.number}</p>
        <p className="readout text-xs" style={{ color: "var(--muted)" }}>{match.time}</p>
      </div>
      <div className="grid grid-cols-[1fr_4.75rem_1fr] items-center gap-1.5">
        <MatchTeam match={match} alliance="red" onTeam={onTeam} />
        <p className="text-center leading-tight">
          {score ? (
            <>
              <span className="readout whitespace-nowrap text-[17px] font-semibold">{score.red}–{score.blue}</span>
              {score.winner === "tie" && <span className="block text-xs font-medium" style={{ color: "var(--muted)" }}>Tie</span>}
            </>
          ) : match.status === "playing" ? (
            <span className="text-[13px] font-semibold" style={{ color: "var(--purple-text)" }}>Playing</span>
          ) : (
            <span className="text-[13px]" style={{ color: "var(--muted)" }}>Upcoming</span>
          )}
        </p>
        <MatchTeam match={match} alliance="blue" onTeam={onTeam} />
      </div>
    </li>
  );
}

/** The winner is a solid plate marked "Won", so it does not rely on colour alone. */
function MatchTeam({ match, alliance, onTeam }: { match: MatchView; alliance: Alliance; onTeam: (team: TeamKey) => void }) {
  const won = match.score?.winner === alliance;
  return (
    <button
      type="button"
      onClick={() => onTeam(match[alliance])}
      className="min-h-11 rounded-lg px-1.5 py-1.5 text-center leading-tight"
      style={
        won
          ? { background: `var(--alliance-${alliance})`, color: "#fff" }
          : { background: `var(--alliance-${alliance}-bg)`, color: `var(--alliance-${alliance})` }
      }
    >
      <span className="sr-only">{alliance === "red" ? "Red" : "Blue"} </span>
      <span className="readout font-semibold">{LIVE_TEAMS[match[alliance]]}</span>
      {won && <span className="block text-[11px] font-semibold">Won</span>}
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number | undefined; sub?: string }) {
  return (
    <div className="p-4" style={{ background: "var(--surface)" }}>
      <dt className="eyebrow" style={{ color: "var(--muted)" }}>{label}</dt>
      <dd className="score mt-3 text-3xl font-semibold">{value ?? "–"}</dd>
      {sub && <dd className="mt-2 text-sm leading-snug" style={{ color: "var(--ink-body)" }}>{sub}</dd>}
    </div>
  );
}

function TeamDialog({ team, views, started, onClose }: {
  team: Standing;
  views: MatchView[];
  started: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // No close() on cleanup: it would fire onClose, and unmounting removes it anyway.
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const own = views.filter((m) => m.red === team.key || m.blue === team.key);
  const { playing, next } = nowAndNext(own);
  const coming = playing ?? next;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-labelledby="team-title"
      className="m-auto max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-xl p-0 backdrop:bg-black/50"
      style={{ ...PANEL, color: "var(--foreground)" }}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="team-title" className="text-3xl font-semibold">{team.team}</h2>
            <p className="mt-1" style={{ color: "var(--ink-body)" }}>
              {started ? `Rank ${team.rank}` : "Not ranked yet"} · {team.wins} won, {team.losses} lost, {team.ties} tied
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg px-4 text-sm font-semibold" style={{ border: "1px solid var(--line)" }}>
            Close
          </button>
        </div>

        <div className="mt-4 rounded-lg px-4 py-3 text-[15px]" style={{ background: "var(--purple-bg)", color: "var(--purple-text)" }}>
          {coming ? (
            <>
              <strong>{playing ? "Playing now" : "Next match"}:</strong> match {coming.number} at {coming.time} PM against{" "}
              {LIVE_TEAMS[coming.red === team.key ? coming.blue : coming.red]}, on {coming.red === team.key ? "red" : "blue"}
            </>
          ) : "All five matches are finished."}
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-xl" style={{ background: "var(--line)", border: "1px solid var(--line)" }}>
          <Stat label="Points" value={team.points} />
          <Stat label="Average" value={team.played ? team.average.toFixed(1) : undefined} />
          <Stat label="Highest" value={team.played ? team.highest : undefined} />
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Bean bags scored</h3>
        <dl className="mt-2 grid grid-cols-4 gap-px overflow-hidden rounded-xl text-center" style={{ background: "var(--line)", border: "1px solid var(--line)" }}>
          {LEVELS.map((l) => (
            <div key={l.key} className="flex flex-col-reverse px-1 py-3" style={{ background: "var(--surface)" }}>
              <dt className="mt-2 text-xs" style={{ color: "var(--muted)" }}>{l.label}</dt>
              <dd className="score text-2xl font-semibold">{team.bags[l.key]}</dd>
            </div>
          ))}
        </dl>
        {team.uncounted > 0 && (
          <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
            Not counting {team.uncounted} match{team.uncounted === 1 ? "" : "es"} entered as a total only.
          </p>
        )}

        <h3 className="mt-6 text-lg font-semibold">Matches</h3>
        <ol className="mt-2">
          {own.map((m) => {
            const alliance: Alliance = m.red === team.key ? "red" : "blue";
            const other: Alliance = alliance === "red" ? "blue" : "red";
            const result = !m.score ? null : m.score.winner === "tie" ? "Tied" : m.score.winner === alliance ? "Won" : "Lost";
            return (
              <li key={m.number} className="flex items-center justify-between gap-3 border-t py-2.5 text-[15px]" style={{ borderColor: "var(--line)" }}>
                <span>
                  <span className="readout font-semibold">{m.number}</span>
                  <span className="readout ml-2 text-sm" style={{ color: "var(--muted)" }}>{m.time}</span>
                  <span className="ml-3">vs <span className="readout font-semibold">{LIVE_TEAMS[m[other]]}</span></span>
                </span>
                <span style={{ color: m.score ? undefined : "var(--muted)" }}>
                  {m.score ? (
                    <><strong>{result}</strong> <span className="readout ml-1">{m.score[alliance]}–{m.score[other]}</span></>
                  ) : m.status === "playing" ? "Playing now" : "Upcoming"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </dialog>
  );
}
