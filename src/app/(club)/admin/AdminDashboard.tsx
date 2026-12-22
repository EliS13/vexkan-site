"use client";

import { useCallback, useEffect, useState } from "react";
import { SIGNUP_STATUSES, type Signup, type SignupStatus } from "@/lib/signups/signup";

/** Everyone who has signed up, and the Excel list for each workshop and program. */

type Row = Signup & { title: string };
type State = "loading" | "locked" | "ready";

const BOX = { borderColor: "var(--line)", background: "var(--surface)" };
const targetOf = (s: Signup) => `${s.kind}/${s.slug}`;

async function send(body: object): Promise<Response> {
  return fetch("/admin/signups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function errorFrom(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? "Something went wrong.";
}

export function AdminDashboard() {
  const [state, setState] = useState<State>("loading");
  const [rows, setRows] = useState<Row[]>([]);
  const [target, setTarget] = useState("all");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/admin/signups", { cache: "no-store" });
      if (res.status === 401) return setState("locked");
      if (!res.ok) setError(await errorFrom(res));
      else {
        setRows(((await res.json()) as { signups: Row[] }).signups);
        setError(null);
      }
    } catch {
      setError("The sign-ups could not be loaded. Check your connection.");
    }
    setState("ready");
  }, []);

  useEffect(() => {
    // In a callback so its setState calls stay off the effect's own call stack.
    Promise.resolve().then(load);
  }, [load]);

  /** Runs a change, and only shows it on screen once the server has kept it. */
  async function change(body: object, apply: () => void) {
    try {
      const res = await send(body);
      if (res.status === 401) return setState("locked");
      if (!res.ok) return setError(await errorFrom(res));
      apply();
      setError(null);
    } catch {
      setError("That change was not saved. Check your connection.");
    }
  }

  function remove(row: Row) {
    const name = `${row.studentFirst} ${row.studentLast}`;
    if (!window.confirm(`Permanently delete the sign-up for ${name}? This cannot be undone.`)) return;
    void change({ action: "delete", id: row.id }, () =>
      setRows((all) => all.filter((r) => r.id !== row.id)),
    );
  }

  const alert = error && (
    <p
      role="alert"
      className="mt-5 rounded-lg px-4 py-3 text-sm"
      style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
    >
      {error}
    </p>
  );

  if (state === "loading") return <p className="text-muted">Loading…</p>;

  if (state === "locked") {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await send({ action: "unlock", passcode }).catch(() => null);
          if (!res) return setError("Check your connection and try again.");
          if (!res.ok) return setError(await errorFrom(res));
          setPasscode("");
          await load();
        }}
        className="max-w-sm"
      >
        <label htmlFor="passcode" className="text-sm font-medium">Passcode</label>
        <input
          id="passcode"
          type="password"
          required
          autoComplete="current-password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-base"
          style={BOX}
        />
        <button
          type="submit"
          className="mt-4 rounded-lg px-5 py-2.5 text-sm font-semibold text-white"
          style={{ background: "var(--purple)" }}
        >
          Open sign-ups
        </button>
        {alert}
      </form>
    );
  }

  const targets = [...new Map(rows.map((r) => [targetOf(r), r])).values()];
  const chosen = targets.find((r) => targetOf(r) === target);
  const shown = chosen ? rows.filter((r) => targetOf(r) === target) : rows;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Workshop or program"
          value={chosen ? target : "all"}
          onChange={(e) => setTarget(e.target.value)}
          className="max-w-full rounded-lg border px-3 py-2 text-sm"
          style={BOX}
        >
          <option value="all">Everything ({rows.length})</option>
          {targets.map((t) => (
            <option key={targetOf(t)} value={targetOf(t)}>
              {t.title} ({rows.filter((r) => targetOf(r) === targetOf(t)).length})
            </option>
          ))}
        </select>
        {chosen && (
          <a
            href={`/admin/signups/excel?${new URLSearchParams({ kind: chosen.kind, slug: chosen.slug })}`}
            download
            className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
            style={{ background: "var(--purple)" }}
          >
            Download Excel
          </a>
        )}
        <button onClick={() => void load()} className="rounded-lg border px-4 py-2 text-sm font-semibold" style={BOX}>
          Refresh
        </button>
        <button
          onClick={() => void change({ action: "lock" }, () => { setRows([]); setState("locked"); })}
          className="ml-auto text-sm font-semibold underline"
        >
          Lock
        </button>
      </div>
      {!chosen && rows.length > 0 && (
        <p className="mt-3 text-sm text-muted">Choose a workshop or program to download its Excel list.</p>
      )}

      {alert}
      {rows.length === 0 && !error && <p className="mt-10 text-muted">No sign-ups yet.</p>}

      {shown.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="text-left">
                {["Received", "Student", "For", "Parent or guardian", "Notes", "Status", ""].map((h) => (
                  <th key={h} className="eyebrow border-b py-2.5 pr-4 text-[var(--muted)]" style={{ borderColor: "var(--line)" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b align-top" style={{ borderColor: "var(--line)" }}>
                  <td className="py-3 pr-4 text-xs text-muted">
                    {new Date(r.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Edmonton" })}
                    {!r.emailedAt && (
                      <span className="mt-1 block font-semibold text-[var(--amber-text)]">Not emailed</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-medium">
                    {r.studentFirst} {r.studentLast}
                    <span className="block font-normal text-muted">{r.studentGrade}</span>
                  </td>
                  <td className="py-3 pr-4">{r.title}</td>
                  <td className="py-3 pr-4">
                    {r.guardianName}
                    <a href={`mailto:${r.guardianEmail}`} className="block hover:underline">{r.guardianEmail}</a>
                    <a href={`tel:${r.guardianPhone}`} className="block text-muted hover:underline">{r.guardianPhone}</a>
                  </td>
                  <td className="max-w-xs whitespace-pre-wrap break-words py-3 pr-4 text-[var(--ink-body)]">{r.notes}</td>
                  <td className="py-3 pr-4">
                    <select
                      aria-label={`Status for ${r.studentFirst} ${r.studentLast}`}
                      value={r.status}
                      onChange={(e) => {
                        const status = e.target.value as SignupStatus;
                        void change({ action: "status", id: r.id, status }, () =>
                          setRows((all) => all.map((x) => (x.id === r.id ? { ...x, status } : x))),
                        );
                      }}
                      className="rounded-lg border px-2 py-1 text-xs"
                      style={BOX}
                    >
                      {SIGNUP_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="py-3">
                    <button onClick={() => remove(r)} className="text-xs font-semibold text-[var(--purple-text)] hover:underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
