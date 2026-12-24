"use client";

/*
 * Plain anchors, not next/link, for every link that crosses the subdomain
 * rewrite. Client-side navigation resolves the literal href against the app's
 * own route tree without applying rewrites, so on signin.vexkan.ca a <Link
 * href="/"> walked into the club site's routes instead of the kiosk and the
 * button appeared to do nothing. A full navigation lets the server rewrite it.
 */

import { useCallback, useMemo, useState } from "react";
import { CLUB_TIMEZONE, describeSchedule, orderGroups } from "@/lib/kiosk/schedule";
import {
  alphabetical,
  clubTotals,
  formatDuration,
  formatHours,
  isSignedIn,
  recentVisits,
  isForgotten,
  sessionMs,
  totalMsFor,
} from "@/lib/kiosk/hours";
import { chooseMergeTarget } from "@/lib/kiosk/merge";
import { postJson, type AdminReply } from "@/lib/kiosk/postJson";
import { AddPhoto } from "./AddPhoto";
import { FaceServerPanel } from "./FaceServerPanel";
import { VisitLog } from "./VisitLog";
import type { Group, KioskState, Member } from "@/lib/kiosk/types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const TABS = { roster: "Groups & roster", visits: "Visits", analytics: "Analytics" };
type Tab = keyof typeof TABS;

/** What the screen holds while locked: nothing. */
const LOCKED: KioskState = { members: [], sessions: [], groups: [] };

export function Admin() {
  /*
   * Starts empty and is filled by the reply to a correct passcode. Anything the
   * page passed in instead would sit in its HTML, readable without one.
   */
  const [state, setState] = useState(LOCKED);
  /** The server's clock as of the last reply. */
  const [now, setNow] = useState(0);
  const [passcode, setPasscode] = useState("");
  /*
   * The passcode is entered once on the lock screen and kept in memory for the
   * rest of the visit. Deliberately not localStorage: an admin session should
   * not outlive the tab on an iPad the whole club can pick up.
   */
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<Tab>("roster");
  /** Whose visits the Visits tab shows. Empty for everyone. */
  const [logMember, setLogMember] = useState("");
  const [photoFor, setPhotoFor] = useState<Member | null>(null);
  /** Which row's menu is open. One at a time, so the list stays readable. */
  const [menuFor, setMenuFor] = useState<string | null>(null);
  /** Free text filter over the roster. A list of 37 is too long to scan. */
  const [search, setSearch] = useState("");
  /** Which member's visit history is expanded. One at a time. */
  const [visitsFor, setVisitsFor] = useState<string | null>(null);
  /** The group whose membership is being edited, if any. */
  const [membersOf, setMembersOf] = useState<Group | null>(null);
  const [renaming, setRenaming] = useState<Member | null>(null);
  const [mergingFrom, setMergingFrom] = useState<Member | null>(null);
  const [groupMenuFor, setGroupMenuFor] = useState<string | null>(null);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [gName, setGName] = useState("");
  const [gDays, setGDays] = useState<number[]>([]);
  const [gFrom, setGFrom] = useState("16:30");
  const [gTo, setGTo] = useState("18:00");
  const [draftFirst, setDraftFirst] = useState("");
  const [draftLast, setDraftLast] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [meetsOn, setMeetsOn] = useState<number[]>([2]);
  const [startsAt, setStartsAt] = useState("16:30");
  const [endsAt, setEndsAt] = useState("18:00");

  const standings = useMemo(
    () => orderGroups(state.groups, now),
    [state.groups, now],
  );

  const send = useCallback(
    async (payload: Record<string, unknown>) => {
      if (passcode.length === 0) {
        setError("The admin session was locked. Unlock again.");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const body = await postJson<AdminReply>("/api/admin", { ...payload, passcode });
        setState({ members: body.members, sessions: body.sessions, groups: body.groups });
        setNow(body.now);
      } catch (err) {
        setError(err instanceof Error ? err.message : "That did not save.");
      } finally {
        setBusy(false);
      }
    },
    [passcode],
  );

  const unlock = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const body = await postJson<AdminReply>("/api/admin", { action: "unlock", passcode });
      setState({ members: body.members, sessions: body.sessions, groups: body.groups });
      setNow(body.now);
      setUnlocked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That passcode is not right.");
      setPasscode("");
    } finally {
      setBusy(false);
    }
  }, [passcode]);

  /*
   * The roster, filtered and in the order it has always been: everyone active
   * first, then by first name. Matching on the full name rather than the first
   * alone, so "Lian" finds Michael Lian without knowing which Michael he is.
   */
  const matching = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...state.members]
      .filter((m) =>
        needle === "" ||
        `${m.firstName} ${m.lastName}`.toLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          Number(b.active) - Number(a.active) || a.firstName.localeCompare(b.firstName),
      );
  }, [state.members, search]);

  /* Nothing about the roster renders until the passcode is accepted. */
  if (!unlocked) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-k-bolt-ink uppercase">
            Administrator
          </p>
          <h1 className="font-serif text-3xl font-bold">Enter the passcode</h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (passcode.length > 0 && !busy) unlock();
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            aria-label="Administrator passcode"
            className="min-h-[72px] rounded-xl border-2 border-k-rule bg-k-card px-4 text-center font-mono text-3xl tracking-[0.3em] text-k-ink"
          />
          <button
            type="submit"
            disabled={busy || passcode.length === 0}
            className="min-h-[72px] rounded-xl bg-k-bolt font-serif text-2xl font-bold text-k-ink disabled:opacity-40"
          >
            {busy ? "Checking…" : "Unlock"}
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg border-2 border-k-berry bg-k-berry/15 px-4 py-3 text-sm text-k-berry-ink">
            {error}
          </p>
        )}

        <a
          href="/"
          className="text-center font-mono text-xs tracking-widest text-k-sketch uppercase"
        >
          Back to kiosk
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-5 p-5">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-k-bolt-ink uppercase">
            Administrator
          </p>
          <h1 className="font-serif text-3xl font-bold">Groups and roster</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setUnlocked(false);
              setPasscode("");
              setState(LOCKED);
            }}
            className="rounded-lg border-2 border-k-rule px-4 py-3 font-mono text-xs tracking-widest text-k-sketch uppercase"
          >
            Lock
          </button>
          <a
            href="/awards"
            className="grid place-items-center rounded-lg border-2 border-k-rule px-4 font-mono text-xs tracking-widest text-k-sketch uppercase"
          >
            Badges
          </a>
          <a
            href="/"
            className="grid place-items-center rounded-lg border-2 border-k-rule px-4 font-mono text-xs tracking-widest text-k-sketch uppercase"
          >
            Back to kiosk
          </a>
        </div>
      </header>

      <nav className="flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`min-h-[52px] rounded-xl border-2 px-5 font-serif font-semibold capitalize ${
              tab === t
                ? "border-k-bolt bg-k-bolt text-k-ink"
                : "border-k-rule bg-k-card text-k-sketch"
            }`}
          >
            {TABS[t]}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="rounded-lg border-2 border-k-berry bg-k-berry/15 px-4 py-3 text-sm text-k-berry-ink">
          {error}
        </p>
      )}

      {tab === "visits" && (
        <VisitLog
          state={state}
          now={now}
          memberId={logMember}
          onMemberChange={setLogMember}
        />
      )}

      {tab === "analytics" && <Analytics state={state} now={now} />}

      {tab === "roster" && (
      <>
      <FaceServerPanel passcode={passcode} />

      <section>
        <h2 className="mb-2 font-serif text-xl font-semibold">Groups</h2>
        <ul className="mb-4 flex flex-col gap-2">
          {standings.map(({ group, phase }) => (
            <li
              key={group.id}
              className="flex items-center gap-3 rounded-xl border-2 border-k-rule bg-k-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-serif text-lg font-semibold">{group.name}</p>
                <p className="font-mono text-[11px] text-k-sketch">
                  {describeSchedule(group)}
                  {phase === "in-session" && <span className="text-k-grass-ink"> · on now</span>}
                </p>
              </div>
              <span className="font-mono text-[11px] text-k-sketch">
                {state.members.filter((m) => m.active && m.groupIds.includes(group.id)).length}{" "}
                members
              </span>
              {/* Imported groups arrived with no schedule at all, so editing
                  one is not an edge case — it is the first thing to do. */}
              <div className="relative shrink-0">
                <button
                  onClick={() => setGroupMenuFor(groupMenuFor === group.id ? null : group.id)}
                  aria-label={`Options for ${group.name}`}
                  aria-expanded={groupMenuFor === group.id}
                  className="min-h-[44px] w-11 rounded-lg border-2 border-k-rule text-lg leading-none text-k-sketch"
                >
                  ⋯
                </button>

                {groupMenuFor === group.id && (
                  <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border-2 border-k-rule bg-k-card shadow-xl">
                    <button
                      onClick={() => {
                        setEditingGroup(group);
                        setGName(group.name);
                        setGDays(group.meetsOn);
                        setGFrom(group.startsAt);
                        setGTo(group.endsAt);
                        setGroupMenuFor(null);
                      }}
                      className="block w-full px-4 py-3 text-left font-serif text-sm hover:bg-k-tint"
                    >
                      Rename and set the time
                    </button>
                    {/*
                      * Membership is edited from the group, not from each
                      * member. A chip per group on every member row meant
                      * scanning 37 rows to answer "who is on 595Y", and the
                      * strip grew wider every time a group was added.
                      */}
                    <button
                      onClick={() => {
                        setMembersOf(group);
                        setGroupMenuFor(null);
                      }}
                      className="block w-full border-t border-k-rule px-4 py-3 text-left font-serif text-sm hover:bg-k-tint"
                    >
                      Add or remove members
                    </button>
                    <button
                      onClick={() => {
                        send({ action: "deleteGroup", groupId: group.id });
                        setGroupMenuFor(null);
                      }}
                      disabled={busy}
                      className="block w-full border-t border-k-rule px-4 py-3 text-left font-serif text-sm text-k-berry-ink hover:bg-k-tint disabled:opacity-40"
                    >
                      Retire this group
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
          {standings.length === 0 && (
            <li className="font-mono text-sm text-k-sketch">No groups yet.</li>
          )}
        </ul>

        <div className="flex flex-wrap items-end gap-3 rounded-xl border-2 border-dashed border-k-rule p-3">
          <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            New group
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="V5RC Build"
              className="mt-1 block min-h-[48px] rounded-lg border-2 border-k-rule bg-k-paper px-3 font-serif text-lg text-k-ink"
            />
          </label>
          <div className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            Meets
            <div className="mt-1 flex gap-1">
              {DAYS.map((day, i) => (
                <button
                  key={day}
                  onClick={() =>
                    setMeetsOn((prev) =>
                      prev.includes(i) ? prev.filter((d) => d !== i) : [...prev, i],
                    )
                  }
                  className={`min-h-[48px] w-11 rounded-lg border-2 text-[11px] ${
                    meetsOn.includes(i)
                      ? "border-k-bolt bg-k-bolt text-k-ink"
                      : "border-k-rule text-k-sketch"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>
          <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            From
            <input
              type="time"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="mt-1 block min-h-[48px] rounded-lg border-2 border-k-rule bg-k-paper px-3 font-mono text-k-ink"
            />
          </label>
          <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
            To
            <input
              type="time"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="mt-1 block min-h-[48px] rounded-lg border-2 border-k-rule bg-k-paper px-3 font-mono text-k-ink"
            />
          </label>
          <button
            onClick={() => {
              send({ action: "createGroup", name, meetsOn, startsAt, endsAt });
              setName("");
            }}
            disabled={busy || name.trim().length === 0}
            className="min-h-[48px] rounded-lg bg-k-bolt px-5 font-serif font-bold text-k-ink disabled:opacity-40"
          >
            Add group
          </button>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-serif text-xl font-semibold">Roster</h2>
        {state.members.length === 0 && (
          <p className="mb-2 font-mono text-sm text-k-sketch">
            Nobody signed up yet.
          </p>
        )}
        {state.members.length > 0 && (
          <div className="mb-2 flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              type="search"
              placeholder="Search the roster"
              aria-label="Search the roster"
              className="min-h-[48px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-4 font-serif text-base"
            />
            {search && (
              <span className="shrink-0 font-mono text-[11px] text-k-sketch">
                {matching.length} of {state.members.length}
              </span>
            )}
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {matching
            .map((member) => {
              const here = isSignedIn(state.sessions, member.id, now);
              return (
                <li
                  key={member.id}
                  className={`rounded-xl border-2 p-3 ${
                    member.active ? "border-k-rule bg-k-card" : "border-k-rule/50 opacity-50"
                  }`}
                >
                  <div className="mb-2 flex items-center gap-3">
                    <div className="size-10 shrink-0 overflow-hidden rounded-lg">
                      {member.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- stored crop
                        <img src={member.photoUrl} alt="" className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center rounded-lg border-2 border-dashed border-k-faint font-mono text-[10px] text-k-sketch">
                          ?
                        </div>
                      )}
                    </div>
                    <p className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">
                      {member.firstName} {member.lastName}
                      {here && <span className="ml-2 font-mono text-[11px] text-k-grass-ink">in the room</span>}
                    </p>

                    {/*
                      * One menu rather than a row of buttons. Every member needs
                      * renaming, a photo and deactivating available, and three
                      * controls per row across a roster of twenty-eight is a wall
                      * of buttons nobody reads.
                      */}
                    <div className="relative shrink-0">
                      <button
                        onClick={() => setMenuFor(menuFor === member.id ? null : member.id)}
                        aria-label={`Options for ${member.firstName} ${member.lastName}`}
                        aria-expanded={menuFor === member.id}
                        className="min-h-[44px] w-11 rounded-lg border-2 border-k-rule text-lg leading-none text-k-sketch"
                      >
                        ⋯
                      </button>

                      {menuFor === member.id && (
                        <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-xl border-2 border-k-rule bg-k-card shadow-xl">
                          <button
                            onClick={() => { setPhotoFor(member); setMenuFor(null); }}
                            disabled={!member.active}
                            className="block w-full px-4 py-3 text-left font-serif text-sm hover:bg-k-tint disabled:opacity-40"
                          >
                            {member.photoUrl ? "Replace photo" : "Add photo"}
                          </button>
                          <button
                            onClick={() => {
                              setRenaming(member);
                              setDraftFirst(member.firstName);
                              setDraftLast(member.lastName === "—" ? "" : member.lastName);
                              setMenuFor(null);
                            }}
                            className="block w-full border-t border-k-rule px-4 py-3 text-left font-serif text-sm hover:bg-k-tint"
                          >
                            Rename
                          </button>
                          <button
                            onClick={() => { setMergingFrom(member); setMenuFor(null); }}
                            disabled={!member.active}
                            className="block w-full border-t border-k-rule px-4 py-3 text-left font-serif text-sm hover:bg-k-tint disabled:opacity-40"
                          >
                            Merge with…
                          </button>
                          <button
                            onClick={() => {
                              send({ action: "setMemberActive", memberId: member.id, active: !member.active });
                              setMenuFor(null);
                            }}
                            disabled={busy}
                            className="block w-full border-t border-k-rule px-4 py-3 text-left font-serif text-sm text-k-berry-ink hover:bg-k-tint disabled:opacity-40"
                          >
                            {member.active ? "Deactivate" : "Restore"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {/*
                    * Tapping a member opens their last five visits. This is the
                    * question actually asked of the roster screen — "has she
                    * been coming?" — and it used to need the analytics tab and
                    * a total that answers it only in aggregate.
                    */}
                  <button
                    onClick={() => setVisitsFor(visitsFor === member.id ? null : member.id)}
                    aria-expanded={visitsFor === member.id}
                    className="w-full rounded-lg border-2 border-k-rule px-3 py-2 text-left font-mono text-[11px] text-k-sketch"
                  >
                    {visitsFor === member.id ? "Hide visits" : "Recent visits"}
                    <span className="float-right">{visitsFor === member.id ? "−" : "+"}</span>
                  </button>

                  {visitsFor === member.id && (
                    <Visits
                      sessions={state.sessions}
                      memberId={member.id}
                      now={now}
                      onSeeAll={() => {
                        setLogMember(member.id);
                        setTab("visits");
                        // The roster is long; the new tab starts at the top.
                        window.scrollTo(0, 0);
                      }}
                    />
                  )}
                </li>
              );
            })}
        </ul>
      </section>

      {editingGroup && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-k-paper/90 p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({
                action: "updateGroup",
                groupId: editingGroup.id,
                name: gName,
                meetsOn: gDays,
                startsAt: gFrom,
                endsAt: gTo,
              });
              setEditingGroup(null);
            }}
            className="flex w-full max-w-md flex-col gap-3 rounded-2xl border-2 border-k-rule bg-k-card p-5"
          >
            <p className="font-mono text-[11px] tracking-widest text-k-bolt-ink uppercase">
              Edit group
            </p>
            <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
              Name
              <input
                autoFocus
                value={gName}
                onChange={(e) => setGName(e.target.value)}
                className="mt-1 min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-serif text-xl text-k-ink"
              />
            </label>

            <div className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
              Meets
              <div className="mt-1 flex gap-1">
                {DAYS.map((day, i) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setGDays((prev) =>
                        prev.includes(i) ? prev.filter((d) => d !== i) : [...prev, i],
                      )
                    }
                    className={`min-h-[48px] flex-1 rounded-lg border-2 text-[11px] ${
                      gDays.includes(i)
                        ? "border-k-bolt bg-k-bolt text-k-ink"
                        : "border-k-rule text-k-sketch"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3">
              <label className="flex-1 font-mono text-[11px] tracking-widest text-k-sketch uppercase">
                From
                <input
                  type="time"
                  value={gFrom}
                  onChange={(e) => setGFrom(e.target.value)}
                  className="mt-1 block min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-mono text-k-ink"
                />
              </label>
              <label className="flex-1 font-mono text-[11px] tracking-widest text-k-sketch uppercase">
                To
                <input
                  type="time"
                  value={gTo}
                  onChange={(e) => setGTo(e.target.value)}
                  className="mt-1 block min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-mono text-k-ink"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingGroup(null)}
                className="min-h-[56px] flex-1 rounded-xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !gName.trim()}
                className="min-h-[56px] flex-1 rounded-xl bg-k-bolt font-serif font-bold text-k-ink disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {renaming && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-k-paper/90 p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({
                action: "renameMember",
                memberId: renaming.id,
                firstName: draftFirst,
                lastName: draftLast,
              });
              setRenaming(null);
            }}
            className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border-2 border-k-rule bg-k-card p-5"
          >
            <p className="font-mono text-[11px] tracking-widest text-k-bolt-ink uppercase">Rename</p>
            <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
              First name
              <input
                autoFocus
                value={draftFirst}
                onChange={(e) => setDraftFirst(e.target.value)}
                className="mt-1 min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-serif text-xl text-k-ink"
              />
            </label>
            <label className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
              Last name
              <input
                value={draftLast}
                onChange={(e) => setDraftLast(e.target.value)}
                className="mt-1 min-h-[56px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-3 font-serif text-xl text-k-ink"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRenaming(null)}
                className="min-h-[56px] flex-1 rounded-xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !draftFirst.trim() || !draftLast.trim()}
                className="min-h-[56px] flex-1 rounded-xl bg-k-bolt font-serif font-bold text-k-ink disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {mergingFrom && (
        <MergeMembers
          member={mergingFrom}
          state={state}
          now={now}
          busy={busy}
          onClose={() => setMergingFrom(null)}
          onMerge={(other) => {
            send({ action: "mergeMembers", memberId: mergingFrom.id, otherId: other.id });
            setMergingFrom(null);
          }}
        />
      )}

      {photoFor && (
        <AddPhoto
          member={photoFor}
          busy={busy}
          passcode={passcode}
          onClose={() => setPhotoFor(null)}
          onSave={(photoUrl) =>
            send({ action: "setMemberPhoto", memberId: photoFor.id, photoUrl })
          }
        />
      )}

      {membersOf && (
        <GroupMembers
          group={membersOf}
          members={state.members}
          busy={busy}
          onClose={() => setMembersOf(null)}
          onToggle={(member, inGroup) =>
            send({
              action: "setMemberGroups",
              memberId: member.id,
              groupIds: inGroup
                ? member.groupIds.filter((id) => id !== membersOf.id)
                : [...member.groupIds, membersOf.id],
            })
          }
        />
      )}

      </>
      )}
    </div>
  );
}

/**
 * One member's last five visits, newest first.
 *
 * Dates are formatted in the club's timezone rather than the iPad's, so a
 * session that ran past 5pm reads on the evening it happened rather than the
 * next morning in UTC.
 */
function Visits({
  sessions,
  memberId,
  now,
  onSeeAll,
}: {
  sessions: KioskState["sessions"];
  memberId: string;
  now: number;
  onSeeAll: () => void;
}) {
  const visits = recentVisits(sessions, memberId);
  const total = sessions.filter((s) => s.memberId === memberId).length;
  if (visits.length === 0) {
    return (
      <p className="rounded-lg bg-k-paper px-3 py-2 font-mono text-[11px] text-k-sketch">
        No visits recorded yet.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-px overflow-hidden rounded-lg bg-k-paper">
      {visits.map((visit) => {
        const forgotten = isForgotten(visit, now);
        const open = visit.signedOutAt === null && !forgotten;
        return (
          <li key={visit.id} className="flex items-baseline gap-3 px-3 py-2">
            <span className="w-28 shrink-0 font-mono text-[11px] text-k-sketch">
              {new Date(visit.signedInAt).toLocaleDateString("en-CA", {
                timeZone: CLUB_TIMEZONE,
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </span>
            <span className="flex-1 font-mono text-[11px] tabular-nums text-k-ink">
              {new Date(visit.signedInAt).toLocaleTimeString("en-CA", {
                timeZone: CLUB_TIMEZONE,
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
            <span
              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                open ? "text-k-grass-ink" : "text-k-sketch"
              }`}
            >
              {open ? "here now" : formatDuration(sessionMs(visit, now))}
              {(visit.autoClosed || forgotten) && !open && <span className="text-k-bolt-ink"> ·est</span>}
            </span>
          </li>
        );
      })}
      {total > visits.length && (
        <li>
          <button
            onClick={onSeeAll}
            className="min-h-[44px] w-full px-3 text-left font-mono text-[11px] text-k-bolt-ink underline underline-offset-4"
          >
            See all {total} visits
          </button>
        </li>
      )}
    </ul>
  );
}

/**
 * Membership for one group, edited from the group's own menu.
 *
 * Deactivated members are left out: they cannot sign in, so putting them on a
 * team only makes the list longer.
 */
function GroupMembers({
  group,
  members,
  busy,
  onClose,
  onToggle,
}: {
  group: Group;
  members: Member[];
  busy: boolean;
  onClose: () => void;
  onToggle: (member: Member, inGroup: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const shown = members
    .filter((m) => m.active)
    .filter((m) => needle === "" || `${m.firstName} ${m.lastName}`.toLowerCase().includes(needle))
    .sort((a, b) => a.firstName.localeCompare(b.firstName));
  const count = members.filter((m) => m.active && m.groupIds.includes(group.id)).length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-k-paper/95 p-4 sm:p-8">
      <header className="mx-auto flex w-full max-w-lg shrink-0 items-center gap-3 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-xl font-semibold">{group.name}</h2>
          <p className="font-mono text-[11px] text-k-sketch">{count} members</p>
        </div>
        <button
          onClick={onClose}
          className="min-h-[44px] shrink-0 rounded-lg border-2 border-k-rule px-4 font-mono text-xs tracking-widest text-k-sketch uppercase"
        >
          Done
        </button>
      </header>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        type="search"
        placeholder="Search"
        aria-label="Search members"
        className="mx-auto mb-2 min-h-[48px] w-full max-w-lg shrink-0 rounded-lg border-2 border-k-rule bg-k-paper px-4 font-serif text-base"
      />

      <ul className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-1 overflow-y-auto">
        {shown.map((member) => {
          const inGroup = member.groupIds.includes(group.id);
          return (
            <li key={member.id}>
              <button
                onClick={() => onToggle(member, inGroup)}
                disabled={busy}
                aria-pressed={inGroup}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-lg border-2 px-3 text-left disabled:opacity-40 ${
                  inGroup
                    ? "border-k-bolt bg-k-bolt/15 text-k-bolt-ink"
                    : "border-k-rule text-k-sketch"
                }`}
              >
                <span className="w-5 shrink-0 text-center font-mono">{inGroup ? "✓" : ""}</span>
                <span className="min-w-0 flex-1 truncate font-serif text-base">
                  {member.firstName} {member.lastName}
                </span>
              </button>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="font-mono text-sm text-k-sketch">Nobody matches that.</li>
        )}
      </ul>
    </div>
  );
}

/**
 * Merging a duplicate record. Pick the other record, then confirm: the screen
 * says which one is kept (the one with more hours) and how many visits move,
 * because this is the one admin action that cannot be undone with a tap.
 */
function MergeMembers({
  member,
  state,
  now,
  busy,
  onClose,
  onMerge,
}: {
  member: Member;
  state: KioskState;
  now: number;
  busy: boolean;
  onClose: () => void;
  onMerge: (other: Member) => void;
}) {
  const [search, setSearch] = useState("");
  const [other, setOther] = useState<Member | null>(null);
  const needle = search.trim().toLowerCase();
  const sameName = (m: Member) =>
    m.firstName.toLowerCase() === member.firstName.toLowerCase() &&
    m.lastName.toLowerCase() === member.lastName.toLowerCase();
  const shown = state.members
    .filter((m) => m.active && m.id !== member.id)
    .filter((m) => needle === "" || `${m.firstName} ${m.lastName}`.toLowerCase().includes(needle))
    .sort((a, b) => Number(sameName(b)) - Number(sameName(a)) || a.firstName.localeCompare(b.firstName));
  const visits = (m: Member) => state.sessions.filter((s) => s.memberId === m.id).length;
  const plural = (n: number) => `${n} visit${n === 1 ? "" : "s"}`;
  const hours = (m: Member) => `${formatHours(totalMsFor(state.sessions, m.id, now))} h`;
  const since = (m: Member) => new Date(m.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  if (other) {
    const { keep, fold } = chooseMergeTarget(member, other, state.sessions, now);
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-k-paper/90 p-6">
        <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border-2 border-k-rule bg-k-card p-5">
          <p className="font-mono text-[11px] tracking-widest text-k-bolt-ink uppercase">Merge</p>
          {[keep, fold].map((m) => (
            <div key={m.id} className="rounded-lg border-2 border-k-rule p-3">
              <p className="font-mono text-[11px] tracking-widest text-k-sketch uppercase">
                {m === keep ? "Keep" : "Fold in, then deactivate"}
              </p>
              <p className="font-serif text-lg font-semibold">{m.firstName} {m.lastName}</p>
              <p className="font-mono text-[11px] text-k-sketch">
                {hours(m)} · {plural(visits(m))} · added {since(m)}
              </p>
            </div>
          ))}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOther(null)}
              className="min-h-[56px] flex-1 rounded-xl border-2 border-k-rule font-mono text-xs tracking-widest text-k-sketch uppercase"
            >
              Back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onMerge(other)}
              className="min-h-[56px] flex-1 rounded-xl bg-k-bolt font-serif font-bold text-k-ink disabled:opacity-40"
            >
              Merge {plural(visits(fold))}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-k-paper/95 p-4 sm:p-8">
      <header className="mx-auto flex w-full max-w-lg shrink-0 items-center gap-3 pb-3">
        <h2 className="min-w-0 flex-1 truncate font-serif text-xl font-semibold">
          Merge {member.firstName} {member.lastName} with…
        </h2>
        <button
          onClick={onClose}
          className="min-h-[44px] shrink-0 rounded-lg border-2 border-k-rule px-4 font-mono text-xs tracking-widest text-k-sketch uppercase"
        >
          Cancel
        </button>
      </header>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        type="search"
        placeholder="Search"
        aria-label="Search members"
        className="mx-auto mb-2 min-h-[48px] w-full max-w-lg shrink-0 rounded-lg border-2 border-k-rule bg-k-paper px-4 font-serif text-base"
      />
      <ul className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-1 overflow-y-auto">
        {shown.map((m) => (
          <li key={m.id}>
            <button
              onClick={() => setOther(m)}
              className={`flex min-h-[52px] w-full items-center gap-3 rounded-lg border-2 px-3 text-left ${
                sameName(m) ? "border-k-bolt text-k-ink" : "border-k-rule text-k-sketch"
              }`}
            >
              <span className="min-w-0 flex-1 truncate font-serif text-base">{m.firstName} {m.lastName}</span>
              <span className="shrink-0 font-mono text-[11px]">{hours(m)} · added {since(m)}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="font-mono text-sm text-k-sketch">Nobody matches that.</li>}
      </ul>
    </div>
  );
}

/**
 * Season totals.
 *
 * Everything is derived from the session rows, so the club total and the sum of
 * the rows below it cannot disagree. Deactivated members stay in the table:
 * their hours happened, and a season report that silently dropped someone who
 * left in March would be wrong rather than tidy.
 */
function Analytics({ state, now }: { state: KioskState; now: number }) {
  const totals = clubTotals(state.members, state.sessions, now);
  const [search, setSearch] = useState("");

  /*
   * The totals above stay whole-club whatever is typed here. Filtering them
   * too would put a number labelled "Total hours" next to a search box and
   * leave it ambiguous which of the two it counted.
   */
  const needle = search.trim().toLowerCase();
  const rows = alphabetical(state.members, state.sessions, now).filter(
    (r) =>
      needle === "" ||
      `${r.member.firstName} ${r.member.lastName}`.toLowerCase().includes(needle),
  );

  const stats: [string, string, string?][] = [
    ["Total hours", formatHours(totals.totalMs) + "h", formatDuration(totals.totalMs)],
    ["People who came", String(totals.attendees), totals.neverAttended + " never signed in"],
    ["Sessions", String(totals.sessions), totals.openSessions + " open now"],
    ["Average visit", formatDuration(totals.averageSessionMs)],
  ];

  return (
    <>
      <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {stats.map(([label, value, sub]) => (
          <div key={label} className="rounded-xl border-2 border-k-rule bg-k-card p-3">
            <p className="font-mono text-[10px] tracking-widest text-k-sketch uppercase">{label}</p>
            <p className="font-serif text-3xl font-bold tabular-nums">{value}</p>
            {sub && <p className="font-mono text-[10px] text-k-sketch">{sub}</p>}
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-2 font-serif text-xl font-semibold">Hours per member</h2>
        {state.members.length > 0 && (
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            type="search"
            placeholder="Search members"
            aria-label="Search hours per member"
            className="mb-2 min-h-[48px] w-full rounded-lg border-2 border-k-rule bg-k-paper px-4 font-serif text-base"
          />
        )}
        {rows.length === 0 ? (
          <p className="font-mono text-sm text-k-sketch">
            {search ? "Nobody matches that." : "Nobody is signed up yet."}
          </p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-k-rule font-mono text-[10px] tracking-widest text-k-sketch uppercase">
                <th className="py-2">Member</th>
                <th className="py-2 text-right">Visits</th>
                <th className="py-2 text-right">Hours</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ member, totalMs, visits, signedIn }) => (
                <tr key={member.id} className="border-b border-k-rule">
                  <td className="py-2 font-serif">
                    {member.firstName} {member.lastName}
                    {!member.active && (
                      <span className="ml-2 font-mono text-[10px] text-k-sketch">inactive</span>
                    )}
                    {signedIn && (
                      <span className="ml-2 font-mono text-[10px] text-k-grass-ink">here now</span>
                    )}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums text-k-sketch">{visits}</td>
                  <td className="py-2 text-right font-mono font-bold tabular-nums">
                    {formatHours(totalMs)}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
