import type { SheetLetter as Letter } from "@/content/book/worksheets";

/** The worksheet's letter, tinted rather than solid so it never looks like a button. */
export function SheetLetter({ letter, size = "md" }: { letter: Letter; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center font-serif font-bold leading-none ${
        size === "lg" ? "h-14 w-14 rounded-xl text-3xl sm:h-16 sm:w-16 sm:text-4xl" : "h-11 w-11 rounded-lg text-2xl"
      }`}
      style={{ background: "var(--purple-bg)", color: "var(--purple-text)" }}
    >
      {letter}
    </span>
  );
}
