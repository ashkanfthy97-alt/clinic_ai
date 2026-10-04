import { cx } from "@/lib/cx";

/** Validation message under a field — danger color (DESIGN.md §8). */
export function FieldError({
  message,
  className,
  id,
}: {
  message: string | null | undefined;
  className?: string;
  id?: string;
}) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={cx("text-meta mt-1.5 text-danger", className)}>
      {message}
    </p>
  );
}
