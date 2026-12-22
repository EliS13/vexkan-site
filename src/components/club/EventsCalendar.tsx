import { events } from "@/content/club/events";
import { isTbd } from "@/content/club/types";
import type { LiveEventsResult } from "@/lib/vexEvents";
import { Card } from "./Card";
import { CompetitionList } from "./CompetitionList";

/**
 * The competition calendar, live from VEX.
 *
 * The fetching stays with the page. This hands what it is given to the
 * filterable list, and supplies what to show when VEX cannot be reached.
 */
export function EventsCalendar({
  live,
  signature,
}: {
  live: LiveEventsResult;
  signature: LiveEventsResult;
}) {
  const competitions = events.filter((e) => e.kind === "competition");

  return (
    <CompetitionList
      alberta={live.ok ? live.events : null}
      signature={signature.ok ? signature.events : []}
      fallback={
        !live.ok && (
        <>
          {/*
           * The live list is unavailable, so the hand-kept events show
           * instead. Saying nothing here would let an outage read as "no
           * competitions this season", which is the failure that matters.
           */}
          <div className="grid gap-5 sm:grid-cols-2">
            {competitions.map((e) => (
              <Card key={e.slug} className="lift-hover h-full">
                <h3 className="text-lg font-semibold">{e.name}</h3>
                <dl className="mt-5 space-y-2 text-sm">
                  <div className="flex gap-3">
                    <dt className="eyebrow w-20 shrink-0 pt-0.5 text-[var(--muted)]">Date</dt>
                    <dd className={isTbd(e.date) ? "text-muted" : "text-[var(--ink-body)]"}>{e.date}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="eyebrow w-20 shrink-0 pt-0.5 text-[var(--muted)]">Where</dt>
                    <dd className={isTbd(e.location) ? "text-muted" : "text-[var(--ink-body)]"}>{e.location}</dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
          <p
            className="mt-8 rounded-lg px-4 py-3 text-sm"
            style={{ background: "var(--amber-bg)", color: "var(--amber-text)" }}
          >
            {live.reason === "unconfigured"
              ? "The live competition list is not switched on yet, so this shows only the events we keep by hand."
              : "We could not reach events.vex.com just now, so this may be out of date."}{" "}
            The full Alberta calendar is always on{" "}
            <a
              href="https://events.vex.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              events.vex.com
            </a>
            .
          </p>
        </>
        )
      }
    />
  );
}
