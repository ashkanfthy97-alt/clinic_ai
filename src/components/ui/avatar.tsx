import { cx } from "@/lib/cx";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, string> = {
  sm: "size-8 text-[13px]",
  md: "size-10 text-[15px]",
  lg: "size-14 text-xl",
};

/**
 * Initials avatar on primary tint (DESIGN.md §8).
 * Takes the first character of each name part — works for Persian names.
 */
export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: Size;
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("");

  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-primary-tint font-medium text-primary",
        sizes[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}
