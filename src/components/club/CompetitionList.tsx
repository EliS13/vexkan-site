"use client";

import { useState } from "react";
import { filterEvents, isFiltering, NO_FILTER, type EventFilter } from "@/lib/eventFilter";
import { featureBothPrograms, remainingAfterFeature, type LiveEvent } from "@/lib/vexEvents";
import { Card } from "./Card";
import { Section } from "./Section";

/** The competitions, with one set of filters over both lists. */

const FAMILIES = [
  { value: "all", label: "All" },
  { value: "iq", label: "VEX IQ" },
  { value: "v5", label: "V5RC" },
] as const;

function EventCard({ event, signature = false }: { event: LiveEvent; signature?: boolean }) {
  const tone = signature ? "teal" : "purple";
  return (
    <Card className="lift-hover h-full">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold">{event.name}</h3>
        <span
          className="eyebrow shrink-0 rounded-lg px-2.5 py-1"
          style={{ background: `var(--${tone}-bg)`, color: `var(--${tone}-text)` }}
        >
          {event.program}
        </span>
      </div>
      <dl className="mt-5 space-y-2 text-sm">
        <div className="flex gap-3">
          <dt className="eyebrow w-20 shrink-0 pt-0.5 text-[var(--muted)]">Date</dt>
          <dd className="text-[var(--ink-body)]">{event.dates}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="eyebrow w-20 shrink-0 pt-0.5 text-[var(--muted)]">Where</dt>
          {/* Signature Events are a trip, so the country matters more than the hall. */}
          <dd className="text-[var(--ink-body)]">{signature ? event.place : event.location}</dd>
        </div>
      </dl>
      <a
        href={event.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-block text-sm font-semibold text-[var(--purple-text)] hover:underline"
      >
        Details on events.vex.com
      </a>
    </Card>
  );
}

function FilterBar({
  filter,
  onChange,
  count,
}: {
  filter: EventFilter;
  /** Only what changed, so two quick changes cannot undo each other. */
  onChange: (change: Partial<EventFilter>) => void;
  count: number;
}) {
  const dateInput = (key: "from" | "to", label: string) => (
    <label className="min-w-0 flex-1 text-sm font-medium text-[var(--ink-body)] sm:flex-none">
      {label}
      <input
        type="date"
        value={filter[key]}
        onChange={(e) => onChange({ [key]: e.target.value })}
        className="mt-1.5 block h-11 w-full min-w-0 rounded-lg border bg-[var(--surface)] px-3 text-base"
        style={{ borderColor: "var(--line)" }}
      />
    </label>
  );

  return (
    <div role="group" aria-label="Filter competitions" className="mb-8 flex flex-wrap items-end gap-4">
      <div
        className="flex w-full gap-0.5 rounded-xl p-1 sm:w-auto"
        style={{ background: "var(--neutral-bg)", border: "1px solid var(--line)" }}
      >
        {FAMILIES.map((f) => {
          const active = filter.family === f.value;
          return (
            <button
              key={f.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ family: f.value })}
              className="h-9 flex-1 rounded-lg px-4 text-sm font-medium transition-colors sm:flex-none"
              style={
                active
                  ? { background: "var(--surface)", color: "var(--foreground)", boxShadow: "var(--shadow-rest)" }
                  : { color: "var(--muted)" }
              }
            >
              {f.label}
            </button>
          );
        })}
      </div>
      <div className="flex w-full gap-4 sm:w-auto">
        {dateInput("from", "From")}
        {dateInput("to", "To")}
      </div>
      <div className="flex h-11 items-center gap-4 text-sm">
        <span role="status" className="text-muted">
          {count} {count === 1 ? "competition" : "competitions"}
        </span>
        {isFiltering(filter) && (
          <button
            type="button"
            onClick={() => onChange(NO_FILTER)}
            className="font-semibold text-[var(--purple-text)] underline underline-offset-4"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

export function CompetitionList({
  alberta,
  signature,
  fallback,
}: {
  /** Null when VEX could not be reached, which must not read as "none". */
  alberta: LiveEvent[] | null;
  signature: LiveEvent[];
  /** Shown in place of the Alberta list when it is null. */
  fallback: React.ReactNode;
}) {
  const [filter, setFilter] = useState(NO_FILTER);
  const filtering = isFiltering(filter);

  const local = filterEvents(alberta ?? [], filter);
  const away = filterEvents(signature, filter);
  /*
   * Signature Events lead with the two soonest and fold the rest away. Once
   * somebody filters, they have asked for these, so nothing stays folded.
   */
  const featured = filtering ? away : featureBothPrograms(away);
  const folded = remainingAfterFeature(away, featured);

  return (
    <>
      <Section id="calendar" title="Competitions in Alberta">
        {(alberta?.length || signature.length > 0) && (
          <FilterBar
            filter={filter}
            onChange={(change) => setFilter((f) => ({ ...f, ...change }))}
            count={local.length + away.length}
          />
        )}
        {alberta === null ? (
          fallback
        ) : local.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2">
            {local.map((e) => <EventCard key={e.id} event={e} />)}
          </div>
        ) : (
          <p className="text-muted">
            {filtering ? "No Alberta competitions match those filters." : "No upcoming Alberta competitions."}
          </p>
        )}
      </Section>

      {signature.length > 0 && (
        <Section tone="surface" title="Signature Events">
          {away.length === 0 && <p className="text-muted">No Signature Events match those filters.</p>}
          <div className="grid gap-5 sm:grid-cols-2">
            {featured.map((e) => <EventCard key={e.id} event={e} signature />)}
          </div>
          {folded.length > 0 && (
            <details className="group mt-6">
              <summary
                className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                style={{ border: "1px solid var(--line)", background: "var(--surface)" }}
              >
                <span className="group-open:hidden">
                  Show {folded.length} more Signature {folded.length === 1 ? "Event" : "Events"}
                </span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {folded.map((e) => <EventCard key={e.id} event={e} signature />)}
              </div>
            </details>
          )}
        </Section>
      )}
    </>
  );
}
