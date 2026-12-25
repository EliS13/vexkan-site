/** Everything about the book itself. The buy link is set here and nowhere else. */

/**
 * Paste the full https:// address of the shop page between the quotes. While it
 * is empty, every "Get the book" button reads "Coming soon" instead.
 */
export const BOOK_URL = "";

/**
 * Every worksheet, blank, in one file for "Print all worksheets". It sits in
 * public/ under this same name, so a newer PDF only has to replace that file.
 */
export const WORKSHEETS_PDF = "Built to Compete worksheets.pdf";

export const book = {
  title: "Built to Compete",
  author: "Eli Seeliger",
  /** Printed in the book as a QR code. This address can never change. */
  guideUrl: "https://vexkan.ca/guide",
  disclaimer:
    "This independent guide is not affiliated with or endorsed by VEX Robotics, the Global Robotics & Science Foundation or the Robotics Education & Competition Foundation.",
} as const;

/** The buy link, or null when there is nothing safe to link to yet. */
export function buyLink(raw: string = BOOK_URL): string | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
