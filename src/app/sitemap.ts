import type { MetadataRoute } from "next";
import { programSlugs } from "@/content/club/programs";
import { SHEETS, sheetHref } from "@/content/book/worksheets";
import { tools } from "@/content/tools";

const BASE = "https://vexkan.ca";

export default function sitemap(): MetadataRoute.Sitemap {
  /*
   * The results and registration pages are gone: the competition record lives
   * on the home page now, and joining goes through /contact rather than a form.
   */
  const pages = ["", "/about", "/programs", "/community", "/contact", "/guide"];
  const programs = programSlugs().map((slug) => `/programs/${slug}`);

  const guide = [
    "/guide/worksheets",
    ...SHEETS.map(sheetHref),
    "/guide/links",
    "/guide/words",
    "/guide/tools",
    ...tools.map((t) => t.href),
    "/guide/ask",
  ];

  return [...pages, ...programs, ...guide].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: new Date(),
  }));
}
