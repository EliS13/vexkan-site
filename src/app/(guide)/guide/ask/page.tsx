import Link from "next/link";
import { isCoachOn } from "@/lib/coach/session";
import { AskTheBook } from "./AskTheBook";

export const metadata = { title: "Ask — Built to Compete" };

export default function AskPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-semibold sm:text-4xl">Ask</h1>
      {/* Settled when the site is built, which is also when a new key or code takes effect. */}
      {isCoachOn() && (
        <p className="mt-3">
          Have a code from your coach?{" "}
          <Link
            href="/guide/ask/coach"
            className="inline-flex min-h-11 items-center font-semibold text-[var(--purple-text)] underline underline-offset-4"
          >
            Talk to the AI coach
          </Link>
        </p>
      )}

      <div className="-mx-5 mt-6 border-y bg-surface px-5 py-6 sm:mx-0 sm:mt-8 sm:rounded-xl sm:border sm:p-6" style={{ borderColor: "var(--line)" }}>
        <AskTheBook />
      </div>
    </div>
  );
}
