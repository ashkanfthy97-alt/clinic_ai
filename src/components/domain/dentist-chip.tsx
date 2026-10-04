import { cx } from "@/lib/cx";

type Props = {
  name: string;
  color?: string;
  size?: "sm" | "md";
  className?: string;
};

/** Dentist chip (DESIGN.md §2.5 legend): name + color dot from users.calendarColor. */
export function DentistChip({
  name,
  color,
  size = "md",
  className,
}: Props) {
  const dotSize = size === "sm" ? 8 : 10;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[13px] text-muted",
        className,
      )}
    >
      {color ? (
        <span
          aria-hidden
          className="rounded-full ring-1 ring-white/70"
          style={{ backgroundColor: color, width: dotSize, height: dotSize }}
        />
      ) : null}
      <span className="min-w-0 flex-1 text-ink font-medium">{name}</span>
    </span>
  );
}
