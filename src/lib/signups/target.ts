import { upcomingWorkshops, workshopIsOpen } from "@/content/club/community";
import { getProgram } from "@/content/club/programs";
import type { SignupKind } from "./signup";

/* Apart from signup.ts so the form does not ship all the site's content to the browser. */

/** The workshop or program a sign-up is for, or null if there is no such thing. */
export function findTarget(
  kind: SignupKind,
  slug: string,
  now: number = Date.now(),
): { title: string; open: boolean } | null {
  if (kind === "program") {
    const program = getProgram(slug);
    return program ? { title: program.title, open: true } : null;
  }
  const workshop = upcomingWorkshops.find((w) => w.slug === slug);
  return workshop ? { title: workshop.title, open: workshopIsOpen(workshop, now) } : null;
}

/** Still readable after a workshop is taken off the site. */
export function targetTitle(kind: SignupKind, slug: string): string {
  return findTarget(kind, slug)?.title ?? slug;
}
