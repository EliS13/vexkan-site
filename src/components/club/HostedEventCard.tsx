import Image from "next/image";
import type { HostedEvent } from "@/content/club/hostedEvent";
import { Button } from "@/components/club/Button";
import { Card } from "@/components/club/Card";

/** An event the club hosts, with its poster, on the community page. */
export function HostedEventCard({ event, past = false }: { event: HostedEvent; past?: boolean }) {
  const facts = [
    { label: "Date", value: `${event.dateLabel}, ${event.timeLabel}` },
    { label: "Where", value: `${event.venue}, ${event.address}` },
    { label: "Grades", value: event.grades },
    { label: "Game", value: event.game },
  ];

  return (
    <Card>
      <div className="grid items-start gap-8 md:grid-cols-[16rem_1fr]">
        <a
          href={event.flyer.src}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-auto block w-full max-w-64 overflow-hidden rounded-xl"
          style={{ border: "1px solid var(--line)" }}
        >
          <Image
            src={event.flyer.src}
            alt={event.flyer.alt}
            width={event.flyer.width}
            height={event.flyer.height}
            sizes="256px"
            className="h-auto w-full"
          />
          <span className="sr-only"> (opens the full-size flyer)</span>
        </a>
        <div>
          <h3 className="text-2xl font-semibold">{event.title}</h3>
          <p className="club-lead mt-2">{event.blurb}, hosted by {event.hosts}.</p>
          <dl className="mt-5 space-y-2 text-sm">
            {facts.map((f) => (
              <div key={f.label} className="flex gap-3">
                <dt className="eyebrow w-20 shrink-0 pt-0.5 text-[var(--muted)]">{f.label}</dt>
                <dd className="text-[var(--ink-body)]">{f.value}</dd>
              </div>
            ))}
          </dl>
          {event.resultsHref && (
            <div className="mt-6">
              <Button href={event.resultsHref}>{past ? "See the results" : "See live scores"}</Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
