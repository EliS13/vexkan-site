import Image from "next/image";
import {
  hostedEvent,
  hostedEventCalendarHref,
  hostedEventIsOnHomePage,
  hostedEventIsOver,
  hostedEventMapsHref,
} from "@/content/club/hostedEvent";
import { Button } from "@/components/club/Button";

/**
 * The club's own event, on the home page directly under the hero so
 * the banner at the top of every page has somewhere to land.
 *
 * Once the event ends it leads with the results for a few days, then drops off.
 */
export function HostedEventSection() {
  if (!hostedEventIsOnHomePage()) return null;
  const over = hostedEventIsOver();

  const facts = [
    { label: "When", value: hostedEvent.dateLabel, sub: hostedEvent.timeLabel },
    { label: "Where", value: hostedEvent.venue, sub: hostedEvent.address },
    { label: "Who", value: hostedEvent.grades, sub: over ? "" : "Beginners welcome!" },
  ];

  return (
    <section
      id={hostedEvent.anchor}
      className="scroll-mt-24 border-b py-16 sm:py-20"
      style={{ background: "var(--purple-bg)", borderColor: "var(--line)" }}
    >
      <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="eyebrow" style={{ color: "var(--purple-text)" }}>
            {over ? "Just finished · We hosted" : "Upcoming event · We’re hosting"}
          </p>
          <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">{hostedEvent.title}</h2>
          <p className="club-lead mt-3">
            {hostedEvent.blurb}, hosted by {hostedEvent.hosts}.
          </p>

          <dl className="mt-8 grid gap-px overflow-hidden rounded-xl sm:grid-cols-3" style={{ background: "var(--line)", border: "1px solid var(--line)" }}>
            {facts.map((f) => (
              <div key={f.label} className="p-5" style={{ background: "var(--surface)" }}>
                <dt className="eyebrow" style={{ color: "var(--muted)" }}>{f.label}</dt>
                <dd className="mt-2 font-semibold leading-snug">{f.value}</dd>
                <dd className="mt-1 text-sm leading-snug" style={{ color: "var(--ink-body)" }}>{f.sub}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 space-y-4">
            {!over && hostedEvent.details.map((d) => (
              <p key={d} style={{ color: "var(--ink-body)" }}>{d}</p>
            ))}
            <p className="text-sm" style={{ color: "var(--muted)" }}>{hostedEvent.game}</p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button href={hostedEvent.resultsHref} size="lg">{over ? "See the results" : "See live scores"}</Button>
            <Button href="/contact" size="lg" variant="secondary">Ask us about it</Button>
            {!over && (
              <>
                <Button href={hostedEventCalendarHref()} size="lg" variant="secondary" external>
                  Add to calendar
                </Button>
                <Button href={hostedEventMapsHref()} size="lg" variant="secondary" external>
                  Get directions
                </Button>
              </>
            )}
          </div>
        </div>

        <a
          href={hostedEvent.flyer.src}
          target="_blank"
          rel="noopener noreferrer"
          className="lift lift-hover mx-auto block w-full max-w-md overflow-hidden rounded-xl"
          style={{ border: "1px solid var(--line)", background: "var(--surface)" }}
        >
          <Image
            src={hostedEvent.flyer.src}
            alt={hostedEvent.flyer.alt}
            width={hostedEvent.flyer.width}
            height={hostedEvent.flyer.height}
            sizes="(max-width: 1024px) 100vw, 448px"
            className="h-auto w-full"
          />
          <span className="sr-only"> (opens the full-size flyer)</span>
        </a>
      </div>
    </section>
  );
}
