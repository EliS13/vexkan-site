import Link from "next/link";

type Variant = "primary" | "secondary";
type Size = "md" | "lg";

type Props = {
  href: string;
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  external?: boolean;
};

const SIZES = {
  md: "px-5 py-2.5 text-sm",
  lg: "px-6 py-3 text-base",
} as const;

/** The one place the site's button is drawn, so links and real buttons can't drift apart. */
export function buttonLook(variant: Variant = "primary", size: Size = "md") {
  return {
    className: `inline-flex items-center justify-center rounded-lg font-semibold transition-opacity hover:opacity-90 ${SIZES[size]}`,
    style:
      variant === "primary"
        ? { background: "var(--purple)", color: "#fff" }
        : { background: "var(--surface)", color: "var(--foreground)", border: "1px solid var(--line)" },
  };
}

export function Button({
  href,
  children,
  variant = "primary",
  size = "md",
  external = false,
}: Props) {
  const look = buttonLook(variant, size);

  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...look}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} {...look}>
      {children}
    </Link>
  );
}

/** The same button for something that happens on the page, such as Print. Tall enough for a thumb. */
export function ActionButton({
  variant,
  size,
  className = "",
  ...rest
}: { variant?: Variant; size?: Size } & Omit<React.ComponentProps<"button">, "style">) {
  const look = buttonLook(variant, size);
  return (
    <button
      type="button"
      {...rest}
      className={`${look.className} min-h-11 disabled:opacity-60 aria-disabled:opacity-60 ${className}`}
      style={look.style}
    />
  );
}
