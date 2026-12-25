"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCloudConfigured } from "@/lib/supabase";
import { AccountMenu } from "./AccountMenu";

/**
 * The Resources section sits inside the club site's own header and footer, so
 * it reads as one site. This bar is the only thing it adds: the way between the
 * book's landing page, its worksheets, links and words, the tools and Ask.
 *
 * The account menu appears only once accounts are switched on. Until then it
 * was a button that led to a page saying it did nothing.
 */
const LINKS = [
  { href: "/guide", label: "Book" },
  { href: "/guide/worksheets", label: "Worksheets" },
  { href: "/guide/links", label: "Links" },
  { href: "/guide/tools", label: "Tools" },
  { href: "/guide/ask", label: "Ask" },
  { href: "/guide/words", label: "Words" },
];

function isActive(pathname: string, href: string) {
  return href === "/guide" ? pathname === "/guide" : pathname.startsWith(href);
}

export function GuideNav() {
  const pathname = usePathname();
  const row = useRef<HTMLElement>(null);

  /* Brings the page you are on into view, when its link is off the side of a phone. */
  useEffect(() => {
    const nav = row.current;
    const current = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !current) return;
    const link = current.getBoundingClientRect();
    const box = nav.getBoundingClientRect();
    nav.scrollLeft += link.left + link.width / 2 - (box.left + box.width / 2);
  }, [pathname]);

  return (
    <div className="border-b" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-1">
        {/* Six links are wider than a phone, so the row slides sideways there. */}
        <nav ref={row} aria-label="Resources" className="-mx-5 min-w-0 overflow-x-auto px-5 [scrollbar-width:none]">
          <ul className="flex items-center gap-1">
            {LINKS.map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-medium transition-colors"
                    style={
                      active
                        ? { background: "var(--neutral-bg)", color: "var(--foreground)" }
                        : { color: "var(--muted)" }
                    }
                  >
                    {l.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {isCloudConfigured && <AccountMenu />}
      </div>
    </div>
  );
}
