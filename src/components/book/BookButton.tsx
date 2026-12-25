import { buttonLook } from "@/components/club/Button";
import { buyLink } from "@/content/book/book";

/**
 * "Get the book", or "Coming soon" until BOOK_URL is set. Never a dead button.
 */
export function BookButton({ size = "md" }: { size?: "md" | "lg" }) {
  const href = buyLink();

  if (!href) {
    /* The size of the button it will become, but flat, so nobody tries to press it. */
    return (
      <span
        className={`inline-flex min-h-11 items-center rounded-lg font-semibold ${size === "lg" ? "px-6 py-3 text-base" : "px-5 py-2.5 text-sm"}`}
        style={{ background: "var(--neutral-bg)", color: "var(--neutral-text)", border: "1px solid var(--line)" }}
      >
        Get the book: coming soon
      </span>
    );
  }

  const look = buttonLook("primary", size);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${look.className} min-h-11`} style={look.style}>
      Get the book<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
