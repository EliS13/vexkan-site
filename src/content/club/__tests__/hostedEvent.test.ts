import { expect, it } from "vitest";
import {
  hostedEventCalendarHref,
  hostedEventIsOnHomePage,
  hostedEventIsOver,
  pastHostedEvents,
} from "@/content/club/hostedEvent";

it("puts the tournament in the calendar at 2:30 to 4:30 PM Alberta time", () => {
  const dates = new URL(hostedEventCalendarHref()).searchParams.get("dates");
  expect(dates).toBe("20261222T203000Z/20261222T223000Z");
});

it("moves the tournament to past when it ends, and off the home page three days later", () => {
  const at = (iso: string) => {
    const now = Date.parse(iso);
    return [hostedEventIsOver(now), hostedEventIsOnHomePage(now), pastHostedEvents(now).length];
  };
  expect(at("2026-12-22T16:29:00-06:00")).toEqual([false, true, 0]);
  expect(at("2026-12-22T16:30:00-06:00")).toEqual([true, true, 1]);
  expect(at("2026-12-25T16:29:00-06:00")).toEqual([true, true, 1]);
  expect(at("2026-12-25T16:30:00-06:00")).toEqual([true, false, 1]);
});
