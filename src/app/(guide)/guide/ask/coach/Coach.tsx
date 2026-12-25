"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookButton } from "@/components/book/BookButton";
import { ActionButton } from "@/components/club/Button";
import { MAX_QUESTION, MAX_QUESTIONS, questionsAsked, readLines, type CoachLine } from "@/lib/coach/chat";
import { useChat, writeChat } from "@/lib/coach/chatStore";
import { Answer } from "./Answer";

const API = "/guide/ask/coach/api";
const NO_ANSWER = "The answer didn’t get through. Your question is still in the box, so you can try again.";

/** One from each part of building and competing, to show what it can help with. */
const EXAMPLES = [
  "Our auto misses by a bit more every run",
  "The intake jams when we drive fast",
  "Our robot pulls to one side",
  "We can’t agree on which design to build",
  "What should our drivers practise first?",
  "How do we get ready for judging?",
];

const field = "rounded-lg border bg-surface px-3.5 py-2.5 text-base";
const fieldStyle = { borderColor: "var(--field-line)" };
const inline = "font-semibold text-[var(--purple-text)] underline underline-offset-4";

async function post(body: object, signal?: AbortSignal) {
  return fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

async function errorFrom(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? NO_ANSWER;
}

export function Coach({ initiallyOpen }: { initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [problem, setProblem] = useState("");
  /* Kept here, so a question isn't lost if the code has to be typed again. */
  const [draft, setDraft] = useState("");

  return open ? (
    <Chat
      draft={draft}
      setDraft={setDraft}
      problem={problem}
      setProblem={setProblem}
      onLocked={() => setOpen(false)}
    />
  ) : (
    <Locked problem={problem} setProblem={setProblem} onOpen={() => setOpen(true)} />
  );
}

function Problem({ text }: { text: string }) {
  return (
    <div role="alert">
      {text && (
        <p
          className="mt-4 rounded-lg px-4 py-3 text-base"
          style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
        >
          {text}{" "}
          <Link href="/guide/ask" className={inline}>
            Ask without the AI
          </Link>
        </p>
      )}
    </div>
  );
}

function Locked({
  problem,
  setProblem,
  onOpen,
}: {
  problem: string;
  setProblem: (text: string) => void;
  onOpen: () => void;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (checking || !code.trim()) return;
    setChecking(true);
    setProblem("");
    try {
      const response = await post({ action: "unlock", code });
      if (response.ok) {
        onOpen();
        /* So coming back to this page finds it open, not a saved copy of it locked. */
        router.refresh();
        return;
      }
      setProblem(await errorFrom(response));
    } catch {
      setProblem("The code couldn’t be checked. Look at your internet connection and try again.");
    }
    setChecking(false);
  }

  return (
    <>
      <p className="club-lead">
        Stuck on your robot? The AI coach asks what you see, explains what might be going on, and suggests one
        thing to test.
      </p>
      <form onSubmit={submit} className="mt-6">
        <label htmlFor="coach-code" className="block text-sm font-medium text-[var(--ink-body)]">
          Code from your coach
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id="coach-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={`${field} min-h-11 w-full min-w-0 flex-1 basis-52`}
            style={fieldStyle}
          />
          <ActionButton type="submit" disabled={checking}>
            {checking ? "Checking…" : "Open the AI coach"}
          </ActionButton>
        </div>
      </form>
      <Problem text={problem} />
      {!problem && (
        <p className="mt-4 text-base">
          No code?{" "}
          <Link href="/guide/ask" className={inline}>
            Ask without the AI
          </Link>{" "}
          is open to everyone.
        </p>
      )}
    </>
  );
}

function Chat({
  draft,
  setDraft,
  problem,
  setProblem,
  onLocked,
}: {
  draft: string;
  setDraft: (text: string) => void;
  problem: string;
  setProblem: (text: string) => void;
  onLocked: () => void;
}) {
  const turns = useChat();
  const [asking, setAsking] = useState<{ question: string; answer: string } | null>(null);
  const stopper = useRef<AbortController | null>(null);
  const latest = useRef<HTMLDivElement>(null);

  /* Leaving the page ends the answer, so nobody pays for words that nobody reads. */
  useEffect(() => () => stopper.current?.abort(), []);

  const question = asking?.question;
  useEffect(() => {
    if (question) latest.current?.scrollIntoView({ block: "start" });
  }, [question]);

  async function ask(raw: string) {
    const text = raw.trim();
    if (!text || asking) return;
    const stop = new AbortController();
    stopper.current = stop;
    setProblem("");
    setDraft("");
    setAsking({ question: text, answer: "" });

    let answer = "";
    let end: Extract<CoachLine, { end: string }>["end"] = "error";
    let message = NO_ANSWER;
    try {
      const response = await post({ turns: [...turns, { who: "student", text }] }, stop.signal);
      if (!response.ok || !response.body) {
        message = await errorFrom(response);
        if (response.status === 401) onLocked();
      } else {
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        for (let rest = ""; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          const read = readLines(rest + value);
          rest = read.rest;
          for (const line of read.lines) {
            if ("end" in line) end = line.end;
            else answer += line.text;
          }
          setAsking({ question: text, answer });
        }
      }
    } catch {
      // Stopped, or the connection dropped. Sorted out below.
    }

    const keep = end === "done" || end === "cut" || (stop.signal.aborted && answer.trim());
    if (keep) {
      writeChat([...turns, { who: "student", text }, { who: "coach", text: answer }]);
      if (end === "cut") setProblem("That answer was too long and got cut off. Ask the AI coach to go on.");
    } else if (end === "refused") {
      setProblem("The AI coach can’t help with that one. Talk to your coach about it.");
    } else {
      setDraft(text);
      if (!stop.signal.aborted) setProblem(message);
    }
    setAsking(null);
  }

  const shown = [
    ...Array.from({ length: turns.length / 2 }, (_, i) => ({
      question: turns[i * 2].text,
      answer: turns[i * 2 + 1].text,
    })),
    ...(asking ? [asking] : []),
  ];
  const full = questionsAsked(turns) >= MAX_QUESTIONS;
  const left = MAX_QUESTION - draft.length;

  return (
    <>
      <p className="club-lead">
        This is an AI, not a person. It can be wrong, so test what it tells you. Please don’t type names, schools
        or phone numbers.
      </p>

      <div role="log" aria-label="Chat with the AI coach" aria-busy={Boolean(asking)} className="mt-8 space-y-10">
        {shown.map((t, i) => {
          const last = i === shown.length - 1;
          return (
            <div key={i} ref={last ? latest : undefined} className="scroll-mt-28">
              <h2 className="whitespace-pre-wrap break-words text-xl font-semibold leading-snug">
                <span className="sr-only">You asked: </span>
                {t.question}
              </h2>
              {t.answer ? (
                <Answer text={t.answer} />
              ) : (
                <p className="mt-3 text-base text-[var(--muted)] motion-safe:animate-pulse">Thinking about it…</p>
              )}
            </div>
          );
        })}
      </div>

      {shown.length === 0 && (
        <div>
          <h2 className="text-xl font-semibold">What’s going on with your robot?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => void ask(example)}
                className="min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:border-[#cdc6bf]"
                style={{ borderColor: "var(--line)" }}
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}

      <Problem text={problem} />

      {full && !asking ? (
        <p className="mt-8 text-base">This chat is full. Start a new one to keep asking.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(draft);
          }}
          className="mt-8"
        >
          <label htmlFor="coach-question" className="block text-sm font-medium text-[var(--ink-body)]">
            {shown.length ? "Answer or ask more" : "Or tell it in your own words"}
          </label>
          <textarea
            id="coach-question"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              /* On a phone, Enter stays a new line and the button sends. */
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              if (window.matchMedia("(pointer: coarse)").matches) return;
              e.preventDefault();
              void ask(draft);
            }}
            readOnly={Boolean(asking)}
            maxLength={MAX_QUESTION}
            rows={3}
            aria-describedby={left <= 200 ? "coach-left" : undefined}
            className={`${field} mt-1.5 block w-full leading-relaxed`}
            style={fieldStyle}
          />
          {left <= 200 && (
            <p id="coach-left" className="mt-1 text-sm text-[var(--muted)]">
              {left} characters left
            </p>
          )}
          <div className="mt-3">
            {asking ? (
              <ActionButton variant="secondary" onClick={() => stopper.current?.abort()}>
                Stop
              </ActionButton>
            ) : (
              <ActionButton type="submit">Ask</ActionButton>
            )}
          </div>
        </form>
      )}

      {turns.length > 0 && (
        <div className="mt-10 border-t pt-5" style={{ borderColor: "var(--line)" }}>
          <p className="text-base leading-relaxed">
            Using an idea from here? Write in your notebook that it came from an AI coach. This chat disappears
            when you close the tab.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ActionButton
              variant="secondary"
              disabled={Boolean(asking)}
              onClick={() => {
                writeChat([]);
                setProblem("");
              }}
            >
              Start a new chat
            </ActionButton>
            <BookButton />
          </div>
        </div>
      )}
    </>
  );
}
