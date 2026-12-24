import {
  aboutTablePhoto,
  awardPhotos,
  certificatePhotos,
  clubSpacePhotos,
  communityPhoto,
  competePhoto,
  competePhotos,
  competitionDayPhotos,
  designAwardPhoto,
  eventFloorPhotos,
  founderPhoto,
  homeBandPhoto,
  homeClassPhotos,
  homeHeroPhotos,
  homeWorldsPhotos,
  pitPhoto,
  practicePhotos,
  programPhotos,
  programsHeroPhoto,
  workshopPhotos,
  worldsPhotos,
  worldsWeekPhotos,
  type Photo,
} from "@/content/club/photos";
import { programs } from "@/content/club/programs";

/**
 * Every place on the club site whose photographs can be changed at
 * /admin/photos, and what it shows until somebody changes it.
 *
 * An id is the key of a row in the database. Renaming one loses the club's
 * change to that spot.
 */

/** The crop the page gives a photograph, so the admin page can show the same one. */
export type Shape = "4/3" | "16/9" | "16/10" | "band" | "square";

export type Slot = {
  page: "Home" | "Programs" | "About" | "Services";
  href: string;
  label: string;
  shape: Shape;
  /** Shown whole over a blurred copy of itself, rather than cropped to the shape. */
  whole?: boolean;
  min: number;
  max: number;
  originals: Photo[];
};

const ONE = { min: 1, max: 1 };
const THREE = { min: 3, max: 3 };
const SLIDES = { min: 1, max: 30 };

const FIXED = {
  "home-hero": { page: "Home", href: "/", label: "Slideshow at the top", shape: "4/3", whole: true, ...SLIDES, originals: homeHeroPhotos },
  "home-band": { page: "Home", href: "/", label: "Wide photo", shape: "band", ...ONE, originals: [homeBandPhoto] },
  "home-classes": { page: "Home", href: "/#what-we-run", label: "Classes and competition teams", shape: "4/3", ...THREE, originals: homeClassPhotos },
  "home-worlds": { page: "Home", href: "/", label: "World Championship, under the scoreboard", shape: "4/3", ...THREE, originals: homeWorldsPhotos },
  "home-awards": { page: "Home", href: "/", label: "Awards slideshow", shape: "16/10", whole: true, ...SLIDES, originals: [...awardPhotos, designAwardPhoto, ...certificatePhotos] },
  "home-compete": { page: "Home", href: "/#where-we-compete", label: "Where we compete", shape: "4/3", ...ONE, originals: [competePhoto] },
  "home-compete-slides": { page: "Home", href: "/#where-we-compete", label: "Competition weekend slideshow", shape: "16/10", whole: true, ...SLIDES, originals: competePhotos },
  "home-pit": { page: "Home", href: "/", label: "At the pit", shape: "4/3", ...ONE, originals: [pitPhoto] },
  "home-day": { page: "Home", href: "/", label: "A competition day, in order", shape: "16/10", whole: true, ...SLIDES, originals: [...competitionDayPhotos, ...eventFloorPhotos] },
  "home-season": { page: "Home", href: "/", label: "And the rest of the season", shape: "16/10", whole: true, ...SLIDES, originals: [...practicePhotos, ...clubSpacePhotos] },
  "programs-hero": { page: "Programs", href: "/programs", label: "Photo at the top", shape: "16/9", ...ONE, originals: [programsHeroPhoto] },
  "programs-building": { page: "Programs", href: "/programs", label: "Most of it is building, slideshow", shape: "16/10", ...SLIDES, originals: workshopPhotos },
  "about-table": { page: "About", href: "/about", label: "How the club actually looks", shape: "4/3", ...ONE, originals: [aboutTablePhoto] },
  "about-worlds": { page: "About", href: "/about", label: "At the World Championship, slideshow", shape: "16/10", ...SLIDES, originals: worldsPhotos },
  "about-week": { page: "About", href: "/about", label: "The rest of that week, slideshow", shape: "16/10", ...SLIDES, originals: worldsWeekPhotos },
  "about-founder": { page: "About", href: "/about", label: "Founder’s picture", shape: "square", ...ONE, originals: [founderPhoto] },
  "services-top": { page: "Services", href: "/community", label: "Photo at the top", shape: "4/3", ...ONE, originals: [communityPhoto] },
} satisfies Record<string, Slot>;

export type SlotId = keyof typeof FIXED | `program-${string}`;

/** One for each program, on its card and at the top of its own page. */
const PROGRAMS = Object.fromEntries(
  programs.map((p): [string, Slot] => [
    `program-${p.slug}`,
    {
      page: "Programs",
      href: `/programs/${p.slug}`,
      label: p.title,
      shape: "4/3",
      ...ONE,
      originals: programPhotos[p.slug] ? [programPhotos[p.slug]] : [],
    },
  ]),
);

export const slots: Record<string, Slot> = { ...FIXED, ...PROGRAMS };

export function getSlot(id: unknown): Slot | undefined {
  return typeof id === "string" && Object.hasOwn(slots, id) ? slots[id] : undefined;
}
