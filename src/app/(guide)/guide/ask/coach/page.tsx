import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { COACH_COOKIE, isCoachOn, verifyCoachCookie } from "@/lib/coach/session";
import { Coach } from "./Coach";

export const metadata: Metadata = {
  title: "AI coach — Built to Compete",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CoachPage() {
  if (!isCoachOn()) notFound();
  const open = verifyCoachCookie((await cookies()).get(COACH_COOKIE)?.value);

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-semibold sm:text-4xl">AI coach</h1>
      <div className="-mx-5 mt-6 border-y bg-surface px-5 py-6 sm:mx-0 sm:mt-8 sm:rounded-xl sm:border sm:p-6" style={{ borderColor: "var(--line)" }}>
        <Coach initiallyOpen={open} />
      </div>

      <details className="mt-8">
        <summary className="min-h-11 cursor-pointer py-2.5 text-base font-semibold">
          For coaches and parents
        </summary>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-base leading-relaxed text-[var(--ink-body)]">
          <li>
            The AI is Claude, made by Anthropic. It is told to explain and ask questions, and never to write a
            team’s code or notebook, to fit VEX’s{" "}
            <a
              href="https://library.globalrobotics.org/hc/en-us/articles/51372675292820-Student-Centered-Policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--purple-text)] underline underline-offset-4"
            >
              Student-Centered Policy<span className="sr-only"> (opens in a new tab)</span>
            </a>
            . It can still make mistakes.
          </li>
          <li>
            Questions are sent to Anthropic, which deletes them within 30 days unless it has to keep them longer
            for safety or legal reasons. This website doesn’t save chats.
          </li>
          <li>Get a parent’s permission before a student under 13 uses it.</li>
        </ul>
      </details>
    </div>
  );
}
