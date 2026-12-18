"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectAll, detectOne, grabFrame, loadFaceEngine } from "@/lib/kiosk/face";
import { useCamera } from "@/lib/kiosk/useCamera";
import { CameraGate } from "./CameraGate";
import { Spinner, WORKING_BUTTON } from "./Spinner";
import { nextPaint, useTapGuard } from "@/lib/kiosk/tapGuard";
import { faceBackend } from "@/lib/kiosk/faceBackend";
import { descriptorFromPhoto } from "@/lib/kiosk/faceRecovery";
import { voteAcrossFrames, VERIFY_DISTANCE, type MatchResult } from "@/lib/kiosk/matching";
import { postJson, type SignInReply } from "@/lib/kiosk/postJson";
import type { KioskState, Member } from "@/lib/kiosk/types";

/*
 * One photo per tap. Sampling several frames was insurance against a blink,
 * but it made the button feel unresponsive. A single frame, frozen on screen
 * the moment it is taken and read afterwards, is faster and legible: you can
 * see exactly what the camera judged you on, and walk away while it decides.
 */

type Mode = { kind: "group" } | { kind: "verify"; member: Member };

/**
 * Names the failure and where it came from.
 *
 * Safari words every SyntaxError as "the string did not match the expected
 * pattern" and identifies nothing else, so an unlabelled one is untraceable —
 * it could be a malformed URL, a bad date, or a rejected input value. Prefixing
 * with the step that failed turns a report of "the string error" into something
 * that points at a single function.
 */
function describeFailure(err: unknown): string {
  if (!(err instanceof Error)) return "unknown error";
  return err.name && err.name !== "Error" ? `${err.name}: ${err.message}` : err.message;
}

/**
 * Why the camera has nothing to compare against.
 *
 * Three different problems used to wear one sentence. An iPad that has never
 * been enrolled on needs members signed up. An iPad holding templates that
 * match nobody needs those particular members again — telling its owner to
 * "sign members up first" sends them to add people already on the roster. And
 * an iPad where the roster has been photographed but this device has not seen
 * any of those faces needs neither: the photographs are enough to start from.
 */
function unenrolledMessage(orphaned: number, fromPhotos: number, where: Where): string {
  const place = where === "home" ? "the home face server" : "this device";
  const photos =
    fromPhotos === 0
      ? ""
      : fromPhotos === 1
        ? " One member already has a sign-up photo their face can be read from."
        : ` ${fromPhotos} members already have a sign-up photo their face can be read from.`;

  if (orphaned === 0) return `Nobody is enrolled on ${place} yet.${photos || " Sign members up first."}`;
  return orphaned === 1
    ? `${cap(place)} has one face saved, but it belongs to somebody no longer on the roster.${photos}`
    : `${cap(place)} has ${orphaned} faces saved, but none of them match anybody on the roster.${photos}`;
}

/** Where faces were looked up: the home face server, or this device's own storage. */
type Where = "home" | "device";

function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Outcome = {
  matched: Member[];
  ambiguous: Member[];
  unknownFaces: number;
  rejected: string[];
};

export function CameraSignIn({
  mode,
  state,
  onDone,
  onClose,
}: {
  mode: Mode;
  state: KioskState;
  onDone: (next: { sessions: KioskState["sessions"]; now: number }, signedIn: Member[]) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState("Starting the camera…");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passcode, setPasscode] = useState("");
  /**
   * The frozen photo being analysed, drawn straight from the captured frame
   * onto a canvas so it is on screen the instant the tap lands — no encode in
   * between. `shutter` counts captures, to replay the flash on each one.
   */
  const frozenRef = useRef<HTMLCanvasElement | null>(null);
  const [frozen, setFrozen] = useState(false);
  /* The face engine is loaded and warmed; until then the photo button waits. */
  const [engineReady, setEngineReady] = useState(false);
  const [shutter, setShutter] = useState(0);
  /** Whether the code entry is showing instead of waiting on a face. */
  const [usingCode, setUsingCode] = useState(false);
  /**
   * What a pass over the members' photographs could do for this iPad, kept in
   * state so the error can offer the work rather than only naming the problem.
   *
   * `stranded` is templates here that belong to nobody on the roster.
   * `fromPhotos` is members with a photograph but no face on this device —
   * which on a fresh iPad is everybody who was ever photographed.
   */
  const [stranded, setStranded] = useState(0);
  const [fromPhotos, setFromPhotos] = useState(0);
  /**
   * Whether the last lookup went to the home face server. Repairing from the
   * photos there needs the organizer passcode, because it writes to faces every
   * device in the house uses; on a lone device it never did.
   */
  const [where, setWhere] = useState<Where>("device");
  const [repairCode, setRepairCode] = useState("");

  /* Greys the button the instant it is tapped and ignores taps until done. */
  const { pending: checking, run: guarded } = useTapGuard();

  const memberById = useCallback(
    (id: string) => state.members.find((m) => m.id === id) ?? null,
    [state.members],
  );

  /*
   * Destructured at the call site. Held as one object, the React compiler infers
   * the whole thing is ref-bearing (getVideo closes over a ref) and rejects
   * every read of it during render.
   */
  const { attach, getVideo, status: camStatus, message: camMessage, start: camStart, resume: camResume, facing, flip } =
    useCamera();

  /*
   * Only the models are loaded up front. The camera itself waits for the tap on
   * CameraGate: iOS Safari rejects getUserMedia outside a user gesture, so
   * starting it here would fail before the permission sheet ever appeared.
   */
  useEffect(() => {
    let cancelled = false;
    /*
     * Already allowed on this device: skip the gate entirely. Started alongside
     * the models rather than after them, so the preview is up while the engine
     * finishes warming instead of the two waits running back to back.
     */
    void camResume();
    (async () => {
      try {
        setStatus("Loading…");
        await loadFaceEngine();
        if (cancelled) return;
        setEngineReady(true);
        setStatus("");
      } catch {
        setError("The face models could not load. Check the connection and try again.");
      }
    })();
    return () => { cancelled = true; };
  }, [mode, camResume]);

  /**
   * Takes the photo, and only the photo.
   *
   * The frame is grabbed and frozen on screen before any recognition starts,
   * with a shutter flash and a "you can step away", then a paint is awaited so
   * all of that is actually visible. Identifying who is in the picture comes
   * after, on the still frame — nobody has to hold their pose while the iPad
   * thinks, which is what made standing at the camera feel awkward.
   */
  const capture = useCallback(async (done: string): Promise<HTMLCanvasElement[]> => {
    const el = getVideo();
    if (!el) return [];
    const frame = grabFrame(el);

    const canvas = frozenRef.current;
    if (canvas) {
      canvas.width = frame.width;
      canvas.height = frame.height;
      canvas.getContext("2d")?.drawImage(frame, 0, 0);
    }
    setFrozen(true);
    setShutter((n) => n + 1);
    setStatus(done);
    await nextPaint();
    return [frame];
  }, [getVideo]);

  const runGroup = useCallback(async () => {
    setBusy(true);
    try {
      /*
       * Squared against the roster first. Templates keyed to a member id that
       * no longer exists are re-linked by name, which is what the roster being
       * rebuilt in Postgres broke: every id changed, so every template on the
       * iPad pointed at nobody and the group photo insisted the club had never
       * enrolled anyone. Whatever cannot be placed is left alone rather than
       * carried into the match, because an id the database rejects fails the
       * whole batch with a message about a string being invalid.
       */
      const backend = await faceBackend();
      setWhere(backend.kind);
      const { enrolledIds, orphaned } = await backend.match(state.members, []);
      const have = new Set(enrolledIds);
      const photographed = state.members.filter((m) => m.photoUrl && !have.has(m.id)).length;
      setStranded(orphaned);
      setFromPhotos(photographed);
      if (enrolledIds.length === 0) {
        setError(unenrolledMessage(orphaned, photographed, backend.kind));
        return;
      }

      const frames = await capture("Got it — you can step away.");
      /*
       * Votes are tallied per member rather than per face. Pairing the same
       * face across frames is fragile when people move; asking "did this member
       * win a match in this frame" is not, and it is the question that matters.
       */
      let unknownFaces = 0;
      const rejected = new Set<string>();

      const perFrameFaces: number[][][] = [];
      for (const frame of frames) {
        const faces = await detectAll(frame);
        const descriptors: number[][] = [];
        for (const face of faces) {
          if (!face.quality.ok) {
            rejected.add(face.quality.reason);
            continue;
          }
          descriptors.push(face.descriptor);
        }
        perFrameFaces.push(descriptors);
      }

      /* Every face in one request, then dealt back out to the frame it came from. */
      const all = perFrameFaces.flat();
      const { results } = all.length > 0 ? await backend.match(state.members, all) : { results: [] };
      let next = 0;
      const perFrame: MatchResult[][] = perFrameFaces.map((faces) => faces.map(() => results[next++]));

      // A face nobody could place, counted from the clearest frame only.
      const best = perFrame.reduce((a, b) => (b.length > a.length ? b : a), [] as MatchResult[]);
      unknownFaces = best.filter((r) => r.decision === "unknown").length;

      const matched: Member[] = [];
      const ambiguous: Member[] = [];
      for (const memberId of enrolledIds) {
        const votes = perFrame.map(
          (frame) =>
            frame.find((r) => r.memberId === memberId) ?? {
              memberId: null,
              distance: Infinity,
              runnerUp: null,
              runnerUpMemberId: null,
              decision: "unknown" as const,
            },
        );
        const vote = voteAcrossFrames(votes, 1);
        const member = memberById(memberId);
        if (!member) continue;
        if (vote.decision === "accept") matched.push(member);
        else if (vote.decision === "ambiguous") ambiguous.push(member);
      }

      setOutcome({ matched, ambiguous, unknownFaces, rejected: [...rejected] });
      setStatus(
        matched.length > 0
          ? `Recognised ${matched.length}.`
          : "Nobody was recognised confidently.",
      );
    } catch (err) {
      setError(`Reading the photo failed — ${describeFailure(err)}`);
    } finally {
      setBusy(false);
    }
  }, [capture, memberById, state.members]);

  /**
   * Puts stranded templates back on their owners, using the photograph each
   * member had taken when they signed up.
   *
   * Every member without a template is read once, and the orphans are matched
   * against those readings. Anything the match is not sure of is left where it
   * is, so the worst outcome is that somebody still has to enroll again — the
   * one outcome ruled out is a face attached to the wrong person.
   */
  /**
   * Gives this iPad faces to compare against, using the photograph each member
   * had taken when they signed up.
   *
   * Two different jobs, in the order that loses the least. A template that is
   * merely stranded on an old id is reattached whole, keeping the five angles
   * it was enrolled with. A member this device has never seen gets a template
   * read out of their photograph instead — one angle rather than five, which
   * is weaker at a turned head and still far better than not being recognised
   * at all. Enrolling properly from their tile replaces it outright.
   */
  const recover = useCallback(async () => {
    setBusy(true);
    setError(null);
    setStatus("Reading the sign-up photos…");
    try {
      const backend = await faceBackend();
      setWhere(backend.kind);
      const { enrolledIds } = await backend.match(state.members, []);
      const have = new Set(enrolledIds);

      const photos: { memberId: string; descriptor: number[] }[] = [];
      let unreadable = 0;
      let unphotographed = 0;
      for (const member of state.members) {
        if (have.has(member.id)) continue;
        if (!member.photoUrl) {
          unphotographed++;
          continue;
        }
        const descriptor = await descriptorFromPhoto(member.photoUrl);
        if (descriptor) photos.push({ memberId: member.id, descriptor });
        else unreadable++;
      }

      /* Stranded templates first, so anybody who really was enrolled keeps
         the five angles rather than being flattened to one. */
      const { reclaimed, seeded } = await backend.recover(state.members, photos, repairCode);

      const after = await backend.match(state.members, []);
      setStranded(after.orphaned);
      setFromPhotos(0);

      const done = reclaimed + seeded;
      if (done === 0) {
        setError(
          unreadable > 0
            ? `No faces could be read. ${unreadable} sign-up ${unreadable === 1 ? "photo has" : "photos have"} no face the camera can make out, so ${unreadable === 1 ? "that member needs" : "those members need"} enrolling from their ${unreadable === 1 ? "tile" : "tiles"}.`
            : "There are no sign-up photos to read faces from. Members have to be enrolled from their tiles first.",
        );
        setStatus("Nothing could be read.");
        return;
      }

      const leftovers = [
        unphotographed > 0 ? `${unphotographed} ${unphotographed === 1 ? "has" : "have"} no photo` : "",
        unreadable > 0 ? `${unreadable} had no readable face` : "",
      ].filter(Boolean);

      setError(
        leftovers.length > 0
          ? `${leftovers.join(" and ")}, so ${leftovers.length === 1 && unphotographed === 1 ? "that member still needs" : "those members still need"} enrolling from their tiles.`
          : null,
      );
      setStatus(`${done} ${done === 1 ? "member" : "members"} ready.`);
    } catch (err) {
      setError(`Reading the sign-up photos failed — ${describeFailure(err)}`);
    } finally {
      setBusy(false);
    }
  }, [repairCode, state.members]);

  const runVerify = useCallback(async () => {
    if (mode.kind !== "verify") return;
    setBusy(true);
    try {
      /* Same repair as the group photo, so one tile is not stuck on a stale
         id while the group shot has already moved past it. */
      const backend = await faceBackend();
      setWhere(backend.kind);
      const { enrolled } = await backend.verify(state.members, mode.member.id, null);
      if (!enrolled) {
        setError(
          `${mode.member.firstName} is not enrolled on ${backend.kind === "home" ? "the home face server" : "this device"} yet.`,
        );
        return;
      }

      const frames = await capture(`Got it, ${mode.member.firstName} — you can step away.`);
      let hits = 0;
      let closest = Infinity;
      for (const frame of frames) {
        const { face } = await detectOne(frame, { allowEdge: true });
        if (!face || !face.quality.ok) continue;
        /*
         * One claimed identity, so this is the 0.6 verification threshold
         * rather than the stricter identification one. Confirming a single
         * person is a far easier question than picking them out of a roster.
         */
        const { distance } = await backend.verify(state.members, mode.member.id, face.descriptor);
        const d = distance ?? Infinity;
        closest = Math.min(closest, d);
        if (d < VERIFY_DISTANCE) hits++;
      }

      if (hits >= 1) {
        setOutcome({ matched: [mode.member], ambiguous: [], unknownFaces: 0, rejected: [] });
        setStatus("Recognised.");
      } else {
        setOutcome({ matched: [], ambiguous: [mode.member], unknownFaces: 0, rejected: [] });
        setStatus(
          closest === Infinity
            ? "No face was found in frame."
            : `Not a confident match (closest ${closest.toFixed(2)}).`,
        );
      }
    } catch (err) {
      setError(`Checking your face failed — ${describeFailure(err)}`);
    } finally {
      setBusy(false);
    }
  }, [capture, mode, state.members]);

  /** Writes the sign-ins. Verified when a face decided it, organizer-gated when not. */
  const commit = useCallback(
    async (members: Member[], verified: boolean) => {
      if (members.length === 0) return;
      setBusy(true);
      try {
        const body = await postJson<SignInReply>("/api/signin", {
            memberIds: members.map((m) => m.id),
            verified,
            passcode: verified ? undefined : passcode,
          });
        onDone(body, body.signedIn ?? []);
      } catch (err) {
        setError(`Saving failed — ${describeFailure(err)}`);
      } finally {
        setBusy(false);
      }
    },
    [onDone, passcode],
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-k-paper/97 p-5">
      <header className="mb-3 flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-k-bolt-ink uppercase">
            {mode.kind === "group" ? "Camera sign in" : `Confirm ${mode.member.firstName}`}
          </p>
          <p className="font-serif text-2xl font-bold">{status}</p>
        </div>
        <div className="flex gap-2">
          {flip && camStatus === "live" && (
            <button
              onClick={() => { setFrozen(false); void flip(); }}
              className="min-h-[56px] rounded-lg border-2 border-k-rule px-5 font-mono text-xs tracking-widest text-k-sketch uppercase"
            >
              {facing === "user" ? "Use back camera" : "Use front camera"}
            </button>
          )}
          <button
            onClick={onClose}
            className="min-h-[56px] rounded-lg border-2 border-k-rule px-5 font-mono text-xs tracking-widest text-k-sketch uppercase"
          >
            Close
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="mb-3 rounded-lg border-2 border-k-berry bg-k-berry/15 px-4 py-3 text-sm text-k-berry-ink">
          <p>{error}</p>
          {/*
            * Offered here rather than buried in admin, because this banner is
            * where somebody actually meets the problem: they tapped the group
            * photo and were told the faces on this iPad belong to nobody.
            */}
          {(stranded > 0 || fromPhotos > 0) && where === "home" && (
            <input
              type="password"
              inputMode="numeric"
              value={repairCode}
              onChange={(e) => setRepairCode(e.target.value)}
              placeholder="Organizer passcode"
              aria-label="Organizer passcode, to update the home face server"
              className="mt-3 min-h-[44px] w-full rounded-lg border-2 border-k-berry bg-k-paper px-3 font-mono text-base text-k-ink"
            />
          )}
          {(stranded > 0 || fromPhotos > 0) && (
            <button
              type="button"
              onClick={recover}
              disabled={busy || (where === "home" && repairCode.length === 0)}
              className="mt-3 min-h-[44px] w-full rounded-lg border-2 border-k-berry px-4 font-mono text-xs tracking-widest text-k-berry-ink uppercase disabled:opacity-40"
            >
              {busy ? "Reading…" : "Use the sign-up photos"}
            </button>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/*
         * The video is positioned to fill, not centred by the grid: place-items-center
         * overrides size-full and leaves it at its natural size in the middle of a
         * black box. object-cover rather than contain so the picture crops to the
         * box instead of letterboxing inside it.
         */}
        <div className="relative min-h-[40vh] overflow-hidden rounded-2xl bg-black">
          {/* Mirrored for the person standing there; the captured pixels are not. */}
          <video
            ref={attach}
            muted
            playsInline
            className={`absolute inset-0 size-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${
              camStatus === "live" ? "" : "hidden"
            }`}
          />
          {/* Always mounted, so a capture can draw into it synchronously. */}
          <canvas
            ref={frozenRef}
            aria-hidden
            className={`absolute inset-0 size-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${
              frozen ? "" : "hidden"
            }`}
          />
          {shutter > 0 && frozen && (
            <div key={shutter} aria-hidden className="kiosk-shutter pointer-events-none absolute inset-0 bg-white" />
          )}
          {camStatus !== "live" && (
            <div className="absolute inset-0 grid place-items-center">
            <CameraGate
              status={camStatus}
                message={camMessage}
                onStart={camStart}
              onCancel={onClose}
            />
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          {!outcome && camStatus === "live" && !usingCode && (
            <button
              onClick={() => void guarded(mode.kind === "group" ? runGroup : runVerify)}
              disabled={camStatus !== "live" || busy || checking || !engineReady}
              aria-busy={busy || checking || !engineReady}
              className={`flex min-h-[88px] items-center justify-center gap-3 rounded-2xl bg-k-bolt px-6 font-serif text-2xl font-bold text-k-ink ${WORKING_BUTTON}`}
            >
              {!engineReady ? (
                <>
                  <Spinner />
                  Loading…
                </>
              ) : busy || checking ? (
                <>
                  <Spinner />
                  {frozen ? (mode.kind === "group" ? "Finding faces…" : "Checking…") : "Taking photo…"}
                </>
              ) : mode.kind === "group" ? "Take the photo" : "Check my face"}
            </button>
          )}

          {/*
           * The code, offered up front rather than only after a face check has
           * failed. Someone not yet enrolled, or standing in bad light, should
           * not have to be refused first to find the way in — and a member
           * waiting on a camera that will not recognise them is the moment the
           * queue at the door stops moving.
           */}
          {!outcome && !usingCode && (
            <button
              onClick={() => setUsingCode(true)}
              className="min-h-[64px] rounded-2xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
            >
              Use a code instead
            </button>
          )}

          {!outcome && usingCode && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const who = mode.kind === "verify" ? [mode.member] : [];
                if (who.length > 0) void commit(who, false);
              }}
              className="flex flex-col gap-3 rounded-2xl border-2 border-k-rule p-4"
            >
              {mode.kind === "verify" && (
                <p className="font-serif text-lg font-semibold">
                  {`Sign ${mode.member.firstName} in with the organizer code`}
                </p>
              )}
              {mode.kind === "verify" && (
                <>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    aria-label="Organizer code"
                    className="min-h-[64px] rounded-xl border-2 border-k-rule bg-k-paper px-4 text-center font-mono text-2xl tracking-[0.3em] text-k-ink"
                  />
                  <button
                    type="submit"
                    disabled={busy || passcode.length === 0}
                    className="min-h-[72px] rounded-2xl bg-k-bolt font-serif text-xl font-bold text-k-ink disabled:opacity-40"
                  >
                    {busy ? "Signing in…" : "Sign in"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => { setUsingCode(false); setPasscode(""); }}
                className="min-h-[56px] font-mono text-xs tracking-widest text-k-sketch uppercase"
              >
                Back to the camera
              </button>
            </form>
          )}

          {outcome && <Results outcome={outcome} onCommit={commit} busy={busy} passcode={passcode} setPasscode={setPasscode} onRetry={() => { setOutcome(null); setFrozen(false); setStatus(""); }} />}
        </div>
      </div>
    </div>
  );
}

function Results({
  outcome,
  onCommit,
  busy,
  passcode,
  setPasscode,
  onRetry,
}: {
  outcome: Outcome;
  onCommit: (members: Member[], verified: boolean) => void;
  busy: boolean;
  passcode: string;
  setPasscode: (v: string) => void;
  onRetry: () => void;
}) {
  const { matched, ambiguous, unknownFaces, rejected } = outcome;

  return (
    <div className="flex flex-col gap-3">
      {matched.length > 0 && (
        <section className="rounded-xl border-2 border-k-grass p-3">
          <h2 className="mb-2 font-mono text-[11px] tracking-widest text-k-grass-ink uppercase">
            Recognised — {matched.length}
          </h2>
          <ul className="mb-3 flex flex-wrap gap-2">
            {matched.map((m) => (
              <li key={m.id} className="rounded-lg bg-k-grass/15 px-3 py-2 font-serif font-semibold">
                {m.firstName} {m.lastName[0]}.
              </li>
            ))}
          </ul>
          <button
            onClick={() => onCommit(matched, true)}
            disabled={busy}
            className="min-h-[64px] w-full rounded-xl bg-k-grass font-serif text-xl font-bold text-k-ink disabled:opacity-40"
          >
            Sign {matched.length === 1 ? "them" : "all"} in
          </button>
        </section>
      )}

      {(ambiguous.length > 0 || unknownFaces > 0) && (
        <section className="rounded-xl border-2 border-k-rule p-3">
          <h2 className="mb-2 font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            Needs an organizer
          </h2>
          {ambiguous.length > 0 && (
            <p className="mb-2 text-sm text-k-sketch">
              Too close to call:{" "}
              <span className="text-k-ink">
                {ambiguous.map((m) => `${m.firstName} ${m.lastName[0]}.`).join(", ")}
              </span>
            </p>
          )}
          {unknownFaces > 0 && (
            <p className="mb-2 text-sm text-k-sketch">
              {unknownFaces} {unknownFaces === 1 ? "face was" : "faces were"} not recognised.
            </p>
          )}
          <label className="mb-2 block font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            Organizer passcode
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="mt-1 min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-mono text-lg text-k-ink"
            />
          </label>
          {ambiguous.length > 0 && (
            <button
              onClick={() => onCommit(ambiguous, false)}
              disabled={busy || passcode.length === 0}
              className="min-h-[64px] w-full rounded-xl border-2 border-k-bolt font-serif text-lg font-bold text-k-bolt-ink disabled:opacity-40"
            >
              Sign in anyway, unverified
            </button>
          )}
        </section>
      )}

      {rejected.length > 0 && (
        <p className="font-mono text-[11px] text-k-sketch">Skipped: {rejected.join(", ")}.</p>
      )}

      <button
        onClick={onRetry}
        disabled={busy}
        className="min-h-[56px] rounded-xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
      >
        Try again
      </button>
    </div>
  );
}
