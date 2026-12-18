"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FACE_SERVER_URL,
  deviceFaceCount,
  homeStatus,
  uploadDeviceFaces,
  type HomeStatus,
} from "@/lib/kiosk/faceBackend";

/**
 * Whether this device can see the home face server, and the one-time move of
 * faces enrolled before it existed.
 *
 * Every face the iPad enrolled before now lives in the iPad's own storage. The
 * upload copies them to the server so the laptops on the home wifi recognise
 * the same people; it never overwrites a face the server already has, so
 * pressing it twice, or from a second iPad, does no harm.
 *
 * Renders nothing when no home server is configured for this deployment.
 */
export function FaceServerPanel({ passcode }: { passcode: string }) {
  const [status, setStatus] = useState<HomeStatus | null>(null);
  const [onDevice, setOnDevice] = useState(0);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus(await homeStatus(true));
    setOnDevice(deviceFaceCount());
  }, []);

  useEffect(() => {
    let live = true;
    void homeStatus(true).then((next) => {
      if (!live) return;
      setStatus(next);
      setOnDevice(deviceFaceCount());
    });
    return () => { live = false; };
  }, []);

  const upload = useCallback(async () => {
    setWorking(true);
    setNote(null);
    try {
      const { added, skipped, total } = await uploadDeviceFaces(passcode);
      setNote(
        `Copied ${added} ${added === 1 ? "face" : "faces"}` +
          (skipped > 0 ? `, skipped ${skipped} the server already had` : "") +
          `. The server now knows ${total}.`,
      );
      await refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "The copy failed.");
    } finally {
      setWorking(false);
    }
  }, [passcode, refresh]);

  if (!FACE_SERVER_URL) return null;

  const line =
    status === null
      ? "Checking…"
      : status.state === "connected"
        ? `Connected. ${status.enrolled} ${status.enrolled === 1 ? "member" : "members"} enrolled, shared with every device on the home wifi.`
        : "Not reachable from this device. Faces are being matched against what this device saved itself.";

  return (
    <section className="rounded-xl border-2 border-k-rule bg-k-card p-4">
      <h2 className="mb-1 font-serif text-xl font-semibold">Home face server</h2>
      <p className="text-sm text-k-sketch">{line}</p>
      {status?.state === "connected" && !status.canSave && (
        <p className="mt-1 text-sm text-k-berry-ink">
          The server has no passcode set, so it cannot save new faces yet.
        </p>
      )}
      {status?.state === "connected" && onDevice > 0 && (
        <button
          type="button"
          onClick={() => void upload()}
          disabled={working}
          className="mt-3 min-h-[52px] rounded-xl border-2 border-k-bolt px-5 font-serif font-semibold text-k-bolt-ink disabled:opacity-40"
        >
          {working
            ? "Copying…"
            : `Copy this device's ${onDevice} ${onDevice === 1 ? "face" : "faces"} to the server`}
        </button>
      )}
      {note && <p className="mt-2 text-sm">{note}</p>}
    </section>
  );
}
