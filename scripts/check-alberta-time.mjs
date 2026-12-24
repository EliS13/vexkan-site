/**
 * Stops an import that would save club times an hour late.
 *
 * Alberta has stayed on UTC-6 all year since 2026-06-18. Node learns that from
 * its own timezone data (release 2026c or newer), not from the Mac it runs on.
 * An older one still puts the clocks back on 2026-11-01, so 8:30pm on a December
 * sheet would be stored as 9:30pm, and nothing afterwards would look wrong.
 */
export function requireCurrentAlbertaTime() {
  const offset = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Edmonton",
    timeZoneName: "shortOffset",
  })
    .formatToParts(new Date("2026-12-24T19:00:00Z"))
    .find((p) => p.type === "timeZoneName")?.value;
  if (offset === "GMT-6") return;

  console.error(
    `\n  This Node (${process.version}, tz ${process.versions.tz}) predates Alberta's move to` +
      ` UTC-6 all year,\n  so it would save winter times an hour late. Update Node, then run` +
      ` this again.\n`,
  );
  process.exit(1);
}
