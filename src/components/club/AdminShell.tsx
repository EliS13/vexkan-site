"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

/** The parts every /admin page shares: the tabs, and the passcode in front of them. */

const TABS = [
  { href: "/admin", label: "Sign-ups" },
  { href: "/admin/photos", label: "Photos" },
];

export function AdminTabs({ onLocked }: { onLocked: () => void }) {
  const pathname = usePathname();
  const [failed, setFailed] = useState(false);

  async function lock() {
    const res = await fetch("/admin/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    }).catch(() => null);
    // A 401 means it is locked already.
    if (res?.ok || res?.status === 401) onLocked();
    else setFailed(true);
  }

  return (
    <div className="mb-8 flex items-center justify-between gap-4">
      <nav aria-label="Admin">
        <ul
          className="flex gap-0.5 rounded-xl p-1"
          style={{ background: "var(--neutral-bg)", border: "1px solid var(--line)" }}
        >
          {TABS.map((t) => {
            const active = pathname === t.href;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className="block rounded-lg px-4 py-2 text-sm font-medium"
                  style={
                    active
                      ? { background: "var(--surface)", color: "var(--foreground)", boxShadow: "var(--shadow-rest)" }
                      : { color: "var(--muted)" }
                  }
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <button type="button" onClick={() => void lock()} className="text-sm font-semibold underline underline-offset-4">
        {failed ? "Not locked, try again" : "Lock"}
      </button>
    </div>
  );
}

export function PasscodeForm({ onUnlocked }: { onUnlocked: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    try {
      const res = await fetch("/admin/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unlock", passcode }),
      });
      if (res.ok) return onUnlocked();
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Something went wrong.");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm">
      <label htmlFor="passcode" className="text-sm font-medium">Passcode</label>
      <input
        id="passcode"
        type="password"
        required
        autoComplete="current-password"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        className="mt-1.5 w-full rounded-lg border bg-[var(--surface)] px-3.5 py-2.5 text-base"
        style={{ borderColor: "var(--line)" }}
      />
      <button
        type="submit"
        disabled={checking}
        className="mt-4 rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        style={{ background: "var(--purple)" }}
      >
        Open
      </button>
      {error && <Alert>{error}</Alert>}
    </form>
  );
}

export function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-5 rounded-lg px-4 py-3 text-sm"
      style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
    >
      {children}
    </p>
  );
}
