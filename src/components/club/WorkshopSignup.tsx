"use client";

import { useState } from "react";
import { SignupForm } from "./SignupForm";

/** "I'm coming" on a workshop card, opening the form in place. */
export function WorkshopSignup({
  slug,
  title,
  enabled,
}: {
  slug: string;
  title: string;
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-6 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        style={{ background: "var(--purple)" }}
      >
        I&apos;m coming<span className="sr-only"> to {title}</span>
      </button>
    );
  }

  return (
    <div className="mt-6 border-t pt-6" style={{ borderColor: "var(--line)" }}>
      <SignupForm kind="workshop" slug={slug} submitLabel="I'm coming" enabled={enabled} />
    </div>
  );
}
