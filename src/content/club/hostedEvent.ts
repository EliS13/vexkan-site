/**
 * The next event the club is hosting itself, as opposed to the VEX
 * competitions in the calendar at the bottom of the home page, which other
 * people run and we travel to.
 *
 * Wording comes from the printed flyer so the site and the poster agree.
 * Everything moves on by itself: when `endsAt` passes, the banner goes and the
 * event moves from upcoming to past on the community page. The home page
 * section stays a few days longer, pointing at the results. To announce the
 * next one, move this object into `earlierEvents` below and write a new one.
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

  /** Where the scores are, during the event and afterwards. */
  resultsHref: "/live",

  /** Anchor on the home page that the banner links to. */
  anchor: "iq-tournament",
} as const;

/** What the past events list needs from an event. */
export type HostedEvent = {
  title: string;
  hosts: string;
  blurb: string;
  grades: string;
  game: string;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  address: string;
  flyer: { src: string; width: number; height: number; alt: string };
  resultsHref?: string;
};

/** Events before the current one, newest first. */
const earlierEvents: HostedEvent[] = [];

export function hostedEventIsOver(now: number = Date.now()) {
  return now >= Date.parse(hostedEvent.endsAt);
}

const HOME_PAGE_DAYS_AFTER = 3;

/** Whether the home page still shows the event: until a few days after it ends. */
export function hostedEventIsOnHomePage(now: number = Date.now()) {
  return now < Date.parse(hostedEvent.endsAt) + HOME_PAGE_DAYS_AFTER * 86_400_000;
}

/** Every event that has finished, newest first. */
export function pastHostedEvents(now: number = Date.now()): HostedEvent[] {
  return hostedEventIsOver(now) ? [hostedEvent, ...earlierEvents] : earlierEvents;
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
