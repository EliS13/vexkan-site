"use client";

import { useId, useRef, useState } from "react";
import { org } from "@/content/club/org";
import {
  GRADES,
  NOTES_MAX,
  hasErrors,
  validateSignup,
  type FieldErrors,
  type SignupField,
  type SignupInput,
  type SignupKind,
} from "@/lib/signups/signup";

/**
 * Signs a student up for a workshop or a program. The site saves it and emails
 * the club, so unlike a mailto link it does not depend on the visitor having a
 * mail app and pressing send in it.
 */

type Values = Omit<SignupInput, "kind" | "slug">;

const EMPTY: Values = {
  studentFirst: "",
  studentLast: "",
  studentGrade: "",
  guardianName: "",
  guardianEmail: "",
  guardianPhone: "",
  notes: "",
};

function ReachUs() {
  return (
    <>
      Email{" "}
      <a className="font-semibold underline underline-offset-4" href={org.emailHref}>{org.email}</a>{" "}
      or call{" "}
      <a className="font-semibold underline underline-offset-4" href={org.phoneHref}>{org.phone}</a>.
    </>
  );
}

export function SignupForm({
  kind,
  slug,
  submitLabel,
  enabled,
}: {
  kind: SignupKind;
  slug: string;
  submitLabel: string;
  enabled: boolean;
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [doneFor, setDoneFor] = useState<string | null>(null);

  if (!enabled) {
    return (
      <p className="max-w-2xl text-[var(--ink-body)]">
        Online sign-up isn&apos;t open yet. <ReachUs />
      </p>
    );
  }

  if (doneFor) {
    return (
      <div
        role="status"
        className="max-w-2xl rounded-xl p-6"
        style={{ background: "var(--teal-bg)", border: "1px solid var(--teal)" }}
      >
        <p className="text-lg font-semibold text-[var(--teal-text)]">
          Thanks, we have {doneFor}&apos;s details.
        </p>
        <p className="mt-2 text-sm text-[var(--ink-body)]">
          We&apos;ll be in touch about next steps.
        </p>
        <button
          type="button"
          onClick={() => {
            // The same parent, so only the student's half starts again.
            setValues((v) => ({ ...v, studentFirst: "", studentLast: "", studentGrade: "", notes: "" }));
            setDoneFor(null);
          }}
          className="mt-5 text-sm font-semibold text-[var(--purple-text)] underline underline-offset-4"
        >
          Sign up another child
        </button>
      </div>
    );
  }

  function showErrors(found: FieldErrors) {
    setErrors(found);
    const first = (Object.keys(EMPTY) as SignupField[]).find((f) => found[f]);
    if (first) (formRef.current?.elements.namedItem(first) as HTMLElement | null)?.focus();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    setProblem(null);

    const input: SignupInput = { kind, slug, ...values };
    const found = validateSignup(input);
    showErrors(found);
    if (hasErrors(found)) return;

    const website = new FormData(e.currentTarget).get("website");
    setSending(true);
    try {
      const res = await fetch("/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, website }),
      });
      if (res.ok) {
        setDoneFor(values.studentFirst.trim());
        return;
      }
      const answer = (await res.json()) as { error?: string; fields?: FieldErrors };
      if (answer.fields) showErrors(answer.fields);
      setProblem(answer.error ?? "We couldn't send that.");
    } catch {
      setProblem(
        `We couldn't send that. Check your connection and try again, or email ${org.email}.`,
      );
    } finally {
      setSending(false);
    }
  }

  function props(name: SignupField) {
    return {
      id: `${id}-${name}`,
      name,
      value: values[name],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
      ) => {
        setValues((v) => ({ ...v, [name]: e.target.value }));
        setErrors((all) => ({ ...all, [name]: undefined }));
      },
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
      className: "mt-1.5 w-full rounded-lg border bg-[var(--surface)] px-3.5 py-2.5 text-base",
      style: { borderColor: errors[name] ? "var(--purple)" : "var(--line)" },
    };
  }

  function field(name: SignupField, label: string, control: React.ReactNode) {
    return (
      <div>
        <label htmlFor={`${id}-${name}`} className="text-sm font-medium text-[var(--ink-body)]">
          {label}
        </label>
        {control}
        {errors[name] && (
          <p id={`${id}-${name}-error`} className="mt-1 text-sm text-[var(--purple-text)]">
            {errors[name]}
          </p>
        )}
      </div>
    );
  }

  return (
    // The method matters even though submit() takes over: without it, a tap
    // before the page finishes loading would put a child's name in the address bar.
    <form ref={formRef} method="post" action="/signup" onSubmit={submit} noValidate className="max-w-2xl">
      <div className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          {field("studentFirst", "Student's first name", <input {...props("studentFirst")} autoComplete="off" />)}
          {field("studentLast", "Student's last name", <input {...props("studentLast")} autoComplete="off" />)}
        </div>
        {field(
          "studentGrade",
          "Grade",
          <select {...props("studentGrade")}>
            <option value="">Choose a grade</option>
            {GRADES.map((g) => <option key={g}>{g}</option>)}
          </select>,
        )}
        {field("guardianName", "Parent or guardian's name", <input {...props("guardianName")} autoComplete="name" />)}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("guardianEmail", "Email", <input {...props("guardianEmail")} type="email" autoComplete="email" />)}
          {field("guardianPhone", "Phone", <input {...props("guardianPhone")} type="tel" autoComplete="tel" />)}
        </div>
        {field(
          "notes",
          "Anything we should know? (optional)",
          <textarea {...props("notes")} rows={3} maxLength={NOTES_MAX} />,
        )}
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label htmlFor={`${id}-website`}>Leave this empty</label>
          <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      {problem && (
        <p
          role="alert"
          className="mt-6 rounded-lg px-4 py-3 text-sm"
          style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
        >
          {problem}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="mt-7 rounded-lg px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ background: "var(--purple)" }}
      >
        {sending ? "Sending…" : submitLabel}
      </button>
      <p className="mt-3 text-xs text-muted">
        Only the club sees these details, and we use them to contact you about this.
      </p>
    </form>
  );
}
