"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/club/AdminShell";
import type { Photo } from "@/content/club/photos";
import { preparePhoto } from "@/lib/photos/prepare";
import { ALT_MAX, CAPTION_MAX } from "@/lib/photos/rules";
import type { Shape, Slot } from "@/lib/photos/slots";

/**
 * One spot on the site. Changes are kept here as a draft and nothing is
 * uploaded until Save, so Cancel really does leave the site alone.
 */

export type EditableSlot = Omit<Slot, "originals"> & {
  id: string;
  photos: Photo[];
  /** Whether the club has changed it from the photographs the site shipped with. */
  changed: boolean;
  hasOriginals: boolean;
};

/** `file` is a new photograph waiting for Save, with `src` a preview of it. */
type Draft = Photo & { key: string; file?: Blob };

const ASPECT: Record<Shape, string> = {
  "4/3": "aspect-[4/3]",
  "16/9": "aspect-[16/9]",
  "16/10": "aspect-[16/10]",
  band: "aspect-[16/5]",
  square: "aspect-square",
};

const BOX = { borderColor: "var(--line)", background: "var(--surface)" };
const SMALL_BUTTON =
  "rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed";

const toDraft = (photos: Photo[]): Draft[] => photos.map((p) => ({ ...p, key: p.src }));

/** The photograph cropped the way the page crops it. */
function Picture({ photo, slot, sizes }: { photo: Draft; slot: EditableSlot; sizes: string }) {
  return (
    <span className={`relative block overflow-hidden ${ASPECT[slot.shape]}`} style={{ background: "var(--neutral-bg)" }}>
      <Image
        src={photo.src}
        alt=""
        fill
        sizes={sizes}
        unoptimized={photo.file !== undefined}
        className={
          slot.whole ? "object-contain" : slot.shape === "square" ? "object-cover object-top" : "object-cover"
        }
      />
    </span>
  );
}

export function SlotEditor({
  slot,
  onSaved,
  onLocked,
}: {
  slot: EditableSlot;
  onSaved: (change: Pick<EditableSlot, "photos" | "changed">) => void;
  onLocked: () => void;
}) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  /** The key of the photograph the picker is replacing, or null when adding. */
  const replacing = useRef<string | null>(null);

  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const photos = draft ?? toDraft(slot.photos);
  const dirty = draft !== null;
  const isList = slot.max > slot.min;
  const current = photos.find((p) => p.key === selected);
  const position = current ? photos.indexOf(current) : -1;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function edit(next: Draft[]) {
    setDraft(next);
    setSaved(false);
    setError(null);
  }

  function update(key: string, change: Partial<Draft>) {
    edit(photos.map((p) => (p.key === key ? { ...p, ...change } : p)));
  }

  function pick(key: string | null) {
    replacing.current = key;
    picker.current?.click();
  }

  async function picked(files: File[]) {
    if (files.length === 0) return;
    const room = replacing.current ? 1 : slot.max - photos.length;
    setBusy("Getting photos ready…");
    const added: Draft[] = [];
    const problems: string[] = [];
    // One at a time: several full-size phone photos at once can crash a phone's browser.
    for (const file of files.slice(0, room)) {
      try {
        const blob = await preparePhoto(file);
        // No description yet, and the old one would describe the old photograph.
        added.push({ key: crypto.randomUUID(), src: URL.createObjectURL(blob), alt: "", file: blob });
      } catch (e) {
        problems.push((e as Error).message);
      }
    }
    if (files.length > room) problems.push(`Only ${room} more would fit, so the rest were left out.`);
    if (added.length > 0) {
      edit(
        replacing.current
          ? photos.map((p) => (p.key === replacing.current ? added[0] : p))
          : [...photos, ...added],
      );
      setSelected(added[0].key);
    }
    setError(problems.join(" ") || null);
    setBusy(null);
  }

  function move(by: -1 | 1) {
    const next = [...photos];
    [next[position], next[position + by]] = [next[position + by], next[position]];
    edit(next);
  }

  function remove(key: string) {
    edit(photos.filter((p) => p.key !== key));
    setSelected((photos[position + 1] ?? photos[position - 1])?.key ?? null);
  }

  function reset() {
    setDraft(null);
    setSelected(null);
    setError(null);
  }

  /** Sends a request, and answers with its body or throws the reason it failed. */
  async function call(url: string, init: RequestInit): Promise<Record<string, unknown>> {
    const res = await fetch(url, { method: "POST", ...init }).catch(() => null);
    if (!res) throw new Error("Check your connection and try again. Nothing on the site has changed.");
    if (res.status === 401) {
      onLocked();
      throw new Error("Enter the passcode again.");
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error((body.error as string) ?? "That was not saved. Try again.");
    return body;
  }

  async function put(list: Draft[] | null) {
    const answer = await call("/admin/photos/api", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot: slot.id,
        photos: list && list.map(({ src, alt, caption }) => ({ src, alt, caption })),
      }),
    });
    onSaved(answer as Pick<EditableSlot, "photos" | "changed">);
    reset();
    setSaved(true);
  }

  async function save() {
    const undescribed = photos.find((p) => !p.alt.trim());
    if (undescribed) {
      setSelected(undescribed.key);
      setError("Write a description for each new photo first.");
      return;
    }
    let list = photos;
    try {
      const waiting = list.filter((p) => p.file).length;
      let done = 0;
      for (const photo of photos) {
        if (!photo.file) continue;
        done += 1;
        setBusy(`Uploading ${done} of ${waiting}…`);
        const { src } = await call("/admin/photos/api/upload", {
          headers: { "Content-Type": "image/jpeg" },
          body: photo.file,
        });
        // Kept as it goes, so trying again after a failure does not start over.
        list = list.map((p) => (p.key === photo.key ? { ...p, src: src as string, file: undefined } : p));
        setDraft(list);
      }
      setBusy("Saving…");
      await put(list);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    if (!window.confirm(`Put the original ${isList || slot.max > 1 ? "photos" : "photo"} back in “${slot.label}”? Photos you added there will be deleted.`)) return;
    setBusy("Putting the originals back…");
    try {
      await put(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="lift rounded-xl p-5 sm:p-6" style={{ background: "var(--surface)", border: "1px solid var(--line)" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h3 className="text-lg font-semibold">{slot.label}</h3>
        <a
          href={slot.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold text-[var(--purple-text)] hover:underline"
        >
          See it on the site
        </a>
      </div>
      <p className="mt-1 text-sm text-muted">
        {isList ? `${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : slot.max === 1 ? "One photo" : `Always ${slot.max} photos`}
        {isList && ", shown in this order"}
      </p>

      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple={isList}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Cleared so picking the same file twice in a row still counts.
          e.target.value = "";
          void picked(files);
        }}
      />

      <ul
        className={`mt-4 grid gap-3 ${
          slot.max === 1
            ? slot.shape === "square" ? "max-w-36" : "max-w-sm"
            : slot.max === 3 ? "max-w-2xl grid-cols-3" : "grid-cols-3 sm:grid-cols-5 lg:grid-cols-7"
        }`}
      >
        {photos.map((p, i) => (
          <li key={p.key}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setSelected(p.key === selected ? null : p.key)}
              aria-pressed={p.key === selected}
              aria-label={`Edit photo ${i + 1}: ${p.alt || "no description yet"}`}
              className="relative block w-full overflow-hidden rounded-lg"
              style={{
                outline: p.key === selected ? "3px solid var(--purple)" : "1px solid var(--line)",
                outlineOffset: p.key === selected ? 2 : 0,
              }}
            >
              <Picture photo={p} slot={slot} sizes={slot.max === 1 ? "384px" : "220px"} />
              {!p.alt.trim() && (
                <span
                  className="absolute inset-x-0 bottom-0 px-2 py-1 text-xs font-semibold"
                  style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
                >
                  Needs a description
                </span>
              )}
            </button>
          </li>
        ))}
        {photos.length < slot.max && (
          <li>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => pick(null)}
              className={`flex w-full items-center justify-center rounded-lg border-2 border-dashed text-sm font-semibold text-[var(--purple-text)] disabled:opacity-40 ${ASPECT[slot.shape]}`}
              style={{ borderColor: "var(--line)" }}
            >
              + Add
            </button>
          </li>
        )}
      </ul>

      {current && (
        <div className="mt-5 grid gap-5 rounded-xl p-4 sm:p-5 md:grid-cols-[18rem_1fr]" style={{ background: "var(--neutral-bg)" }}>
          <div>
            <div className="overflow-hidden rounded-lg">
              <Picture photo={current} slot={slot} sizes="(max-width: 768px) 100vw, 288px" />
            </div>
            <p className="mt-2 text-xs text-muted">
              {slot.whole ? "The site shows the whole photo." : "This is how the site crops it."}
            </p>
          </div>
          <div className="min-w-0">
            <label htmlFor={`${id}-alt`} className="text-sm font-medium">Description</label>
            <textarea
              id={`${id}-alt`}
              rows={3}
              maxLength={ALT_MAX}
              value={current.alt}
              disabled={busy !== null}
              onChange={(e) => update(current.key, { alt: e.target.value })}
              placeholder="Three clubbers testing their robot on the field."
              className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-base"
              style={BOX}
            />
            <p className="text-xs text-muted">
              Read aloud to blind visitors and used by Google. Say what’s in the photo, without children’s names.
            </p>

            {slot.shape !== "square" && slot.shape !== "band" && (
              <>
                <label htmlFor={`${id}-caption`} className="mt-4 block text-sm font-medium">
                  Caption under the photo (optional)
                </label>
                <input
                  id={`${id}-caption`}
                  maxLength={CAPTION_MAX}
                  value={current.caption ?? ""}
                  disabled={busy !== null}
                  onChange={(e) => update(current.key, { caption: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-base"
                  style={BOX}
                />
              </>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" disabled={busy !== null} onClick={() => pick(current.key)} className={SMALL_BUTTON} style={BOX}>
                Replace photo
              </button>
              {slot.max > 1 && (
                <>
                  <button type="button" disabled={busy !== null || position === 0} onClick={() => move(-1)} className={SMALL_BUTTON} style={BOX}>
                    ← Earlier
                  </button>
                  <button type="button" disabled={busy !== null || position === photos.length - 1} onClick={() => move(1)} className={SMALL_BUTTON} style={BOX}>
                    Later →
                  </button>
                </>
              )}
              {isList && (
                <button type="button" disabled={busy !== null || photos.length <= slot.min} onClick={() => remove(current.key)} className={SMALL_BUTTON} style={BOX}>
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && <Alert>{error}</Alert>}

      {(dirty || busy || saved || (slot.changed && slot.hasOriginals)) && (
        <div className="mt-5 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-3 text-sm">
          {dirty && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void save()}
                className="rounded-lg px-5 py-2.5 font-semibold text-white disabled:opacity-60"
                style={{ background: "var(--purple)" }}
              >
                {busy ?? "Save to the site"}
              </button>
              <button type="button" disabled={busy !== null} onClick={reset} className="font-semibold underline underline-offset-4 disabled:opacity-40">
                Cancel
              </button>
            </>
          )}
          {!dirty && busy && <span role="status">{busy}</span>}
          {!dirty && !busy && saved && (
            <span role="status" className="font-semibold text-[var(--teal-text)]">Saved. It’s on the site now.</span>
          )}
          {!dirty && !busy && slot.changed && slot.hasOriginals && (
            <button type="button" onClick={() => void restore()} className="text-muted underline underline-offset-4">
              Put the {slot.max > 1 ? "originals" : "original"} back
            </button>
          )}
        </div>
      )}
    </article>
  );
}
