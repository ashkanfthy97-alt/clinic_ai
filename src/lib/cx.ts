/**
 * Minimal class-name joiner (clsx-like, zero deps).
 * Filters falsy values so callers can do cx("a", cond && "b").
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
