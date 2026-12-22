/**
 * The next event the club is hosting itself, as opposed to the VEX
 * competitions in the calendar at the bottom of the home page, which other
 * people run and we travel to.
 *
 * Wording comes from the printed flyer so the site and the poster agree.
 * Once `endsAt` has passed, the banner and the home page section both
 * disappear on their own, so nothing goes stale if nobody remembers to take
 * it down. To announce the next one, replace this object.
 */
export const hostedEvent = {
  title: "VEX IQ Robotics Tournament",
  hosts: "VexKan Robotics Club and Ecssen Career School",
  blurb: "A Calgary community robotics event",
  grades: "Open to students in Grades 1–12",
  game: "2026–27 VEX IQ Game: Level Up",

  /** Shown as written; the instants below are what the code compares against. */
  dateLabel: "Tuesday, December 22, 2026",
  shortDateLabel: "Tue, Dec 22",
  timeLabel: "2:30–4:30 PM",
  /** Alberta stopped changing its clocks in 2026 and stays on UTC−6 all year. */
  startsAt: "2026-12-22T14:30:00-06:00",
  endsAt: "2026-12-22T16:30:00-06:00",

  venue: "Dalhousie Community Centre",
  address: "5432 Dalhart Road NW, Calgary, AB T3A 1V6",

  details: [
    "Learn from VexKan team members, form a team on site, and compete in a friendly robotics tournament.",
    "VEX IQ gives participants hands-on experience building, programming, and driving robots while developing teamwork and problem-solving skills.",
  ],

  flyer: {
    src: "/events/vex-iq-tournament-2026-12-22-230pm.jpg",
    width: 1086,
    height: 1448,
    alt:
      "Flyer for the VEX IQ Robotics Tournament hosted by VexKan Robotics Club and Ecssen Career School: " +
      "Tuesday, December 22, 2026, 2:30–4:30 PM at Dalhousie Community Centre, 5432 Dalhart Road NW, Calgary. " +
      "Open to Grades 1–12. Beginners welcome!",
  },

  /** Anchor on the home page that the banner links to. */
  anchor: "iq-tournament",
} as const;

export function hostedEventIsOver(now: number = Date.now()) {
  return now >= Date.parse(hostedEvent.endsAt);
}

export function hostedEventMapsHref() {
  const q = `${hostedEvent.venue}, ${hostedEvent.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** A prefilled Google Calendar event, so a parent can save it in one tap. */
export function hostedEventCalendarHref() {
  const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: hostedEvent.title,
    dates: `${utc(hostedEvent.startsAt)}/${utc(hostedEvent.endsAt)}`,
    details: `${hostedEvent.details.join(" ")}\n\nHosted by ${hostedEvent.hosts}. ${hostedEvent.grades}. Beginners welcome!`,
    location: `${hostedEvent.venue}, ${hostedEvent.address}`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
