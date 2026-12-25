import type { Metadata } from "next";
import { ClubHeader } from "@/components/club/ClubHeader";
import { ClubFooter } from "@/components/club/ClubFooter";
import { GuideNav } from "@/components/GuideNav";
import { book } from "@/content/book/book";

export const metadata: Metadata = {
  title: "Built to Compete — Free worksheets, links and tools",
  description:
    "The free companion to Built to Compete by Eli Seeliger: 13 worksheets, every link in the book, a word list, and tools for VEX IQ and V5RC teams.",
};

/**
 * Resources share the club site's chrome, so following "Resources" from the
 * club never feels like landing on a different website. The colours, fonts and
 * buttons are the club's too. All GuideNav adds is the section's own links
 * underneath the club header.
 */
export default function GuideLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="club flex min-h-full flex-1 flex-col">
      <ClubHeader />
      <GuideNav />
      <main id="main" className="flex-1">
        {children}
      </main>
      <ClubFooter notice={book.disclaimer} />
    </div>
  );
}
