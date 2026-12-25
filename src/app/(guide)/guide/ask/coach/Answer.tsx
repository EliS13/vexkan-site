import { Fragment } from "react";
import Link from "next/link";
import { parseAnswer, type Piece } from "@/lib/coach/answer";

function Words({ pieces }: { pieces: Piece[] }) {
  return pieces.map((p, i) => {
    const text = p.href ? (
      <Link href={p.href} className="font-semibold text-[var(--purple-text)] underline underline-offset-4">
        {p.text}
      </Link>
    ) : (
      p.text
    );
    return p.bold ? <strong key={i}>{text}</strong> : <Fragment key={i}>{text}</Fragment>;
  });
}

/** The AI's answer. Always shown as words, never as page code, whatever it sends. */
export function Answer({ text }: { text: string }) {
  return (
    <div className="mt-3 space-y-3 break-words text-base leading-relaxed text-[var(--ink-body)]">
      {parseAnswer(text).map((block, b) => {
        const items = block.items.map((pieces, i) => (
          <li key={i} className="pl-1">
            <Words pieces={pieces} />
          </li>
        ));
        if (block.kind === "numbers") {
          return (
            <ol key={b} start={block.start} className="list-decimal space-y-2 pl-6">
              {items}
            </ol>
          );
        }
        if (block.kind === "dots") {
          return (
            <ul key={b} className="list-disc space-y-2 pl-6">
              {items}
            </ul>
          );
        }
        return (
          <p key={b}>
            {block.items.map((pieces, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                <Words pieces={pieces} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
