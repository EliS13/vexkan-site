import { expect, it } from "vitest";
import { hostedEventCalendarHref } from "@/content/club/hostedEvent";

it("puts the tournament in the calendar at 2:30 to 4:30 PM Alberta time", () => {
  const dates = new URL(hostedEventCalendarHref()).searchParams.get("dates");
  expect(dates).toBe("20261222T203000Z/20261222T223000Z");
});
