import Anthropic from "@anthropic-ai/sdk";
import type { CoachLine, Turn } from "./chat";
import { COACH_PROMPT } from "./prompt";

/**
 * Asks Claude for the coach's next answer. Server only: the key must never
 * reach the browser, where anyone could copy it.
 */
const MODEL = "claude-opus-5-6";
/* Covers the thinking as well as the answer, so it is roomier than the answer needs. */
const MAX_TOKENS = 6000;

type Events = AsyncIterable<Anthropic.Beta.BetaRawMessageStreamEvent>;

/** Rejects if Claude can't be reached, before anything has been said. */
export async function askClaude(turns: Turn[], signal: AbortSignal): Promise<Events> {
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  return client.beta.messages.create(
    {
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "medium" },
      /* The instructions are shared by every chat, and the chat so far by its next question. */
      system: [{ type: "text", text: COACH_PROMPT, cache_control: { type: "ephemeral" } }],
      cache_control: { type: "ephemeral" },
      messages: turns.map((t) => ({ role: t.who === "student" ? "user" : "assistant", content: t.text })),
      /* If a safety check stops the first model by mistake, another one answers. */
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      stream: true,
    },
    { signal },
  );
}

/** The words as they arrive, then how it ended. Logs what it cost, never what was said. */
export async function* coachLines(events: Events): AsyncGenerator<CoachLine> {
  let stop: string | null = null;
  let said = false;
  try {
    for await (const event of events) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        said ||= event.delta.text.trim() !== "";
        yield { text: event.delta.text };
      } else if (event.type === "message_delta") {
        stop = event.delta.stop_reason;
        const u = event.usage;
        console.info(
          `ai coach: ${stop}, ${u.input_tokens ?? 0} in, ${u.cache_read_input_tokens ?? 0} cached, ${u.output_tokens} out`,
        );
      }
    }
  } catch (error) {
    console.error("ai coach stopped early:", describe(error));
    yield { end: "error" };
    return;
  }
  if (stop === "refusal") yield { end: "refused" };
  else if (!said || stop === null) yield { end: "error" };
  else yield { end: stop === "max_tokens" ? "cut" : "done" };
}

/** Enough to fix the problem, without the request, which holds what the student wrote. */
export function describe(error: unknown): string {
  if (error instanceof Anthropic.APIError) return `${error.status ?? "no answer"} ${error.message}`;
  return error instanceof Error ? error.message : "unknown error";
}
