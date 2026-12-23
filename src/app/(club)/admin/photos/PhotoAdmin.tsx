"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTabs, Alert, PasscodeForm } from "@/components/club/AdminShell";
import { SlotEditor, type EditableSlot } from "./SlotEditor";

/** Every place on the site that shows photographs, grouped by the page it is on. */

type State = "loading" | "locked" | "ready";

export function PhotoAdmin() {
  const [state, setState] = useState<State>("loading");
  const [slots, setSlots] = useState<EditableSlot[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/admin/photos/api", { cache: "no-store" });
      if (res.status === 401) return setState("locked");
      const body = (await res.json()) as { slots?: EditableSlot[]; error?: string };
      setSlots(body.slots ?? []);
      setError(res.ok ? null : (body.error ?? "The photos could not be loaded."));
    } catch {
      setError("The photos could not be loaded. Check your connection.");
    }
    setState("ready");
  }, []);

  useEffect(() => {
    // In a callback so its setState calls stay off the effect's own call stack.
    Promise.resolve().then(load);
  }, [load]);

  if (state === "loading") return <p className="text-muted">Loading…</p>;
  if (state === "locked") return <PasscodeForm onUnlocked={() => void load()} />;

  const pages = [...new Set(slots.map((s) => s.page))];

  return (
    <div>
      <AdminTabs onLocked={() => { setSlots([]); setState("locked"); }} />
      {error && <Alert>{error}</Alert>}

      {pages.length > 0 && (
        <nav aria-label="Pages" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <span className="text-muted">Jump to</span>
          {pages.map((page) => (
            <a key={page} href={`#${page}`} className="font-semibold text-[var(--purple-text)] hover:underline">
              {page}
            </a>
          ))}
        </nav>
      )}

      {pages.map((page) => (
        <section key={page} id={page} className="scroll-mt-24 pt-10">
          <h2 className="text-2xl font-semibold">{page}</h2>
          <div className="mt-5 grid gap-5">
            {slots
              .filter((s) => s.page === page)
              .map((slot) => (
                <SlotEditor
                  key={slot.id}
                  slot={slot}
                  onSaved={(change) =>
                    setSlots((all) => all.map((s) => (s.id === slot.id ? { ...s, ...change } : s)))
                  }
                  onLocked={() => setState("locked")}
                />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
