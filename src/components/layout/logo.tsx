/**
 * ClinicAI logotype mark — brass-trim tooth glyph (DESIGN.md §4.1).
 * Pure SVG, safe in server and client components.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={
        className ??
        "inline-flex size-8 items-center justify-center rounded-full bg-primary-tint text-primary"
      }
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M5.2 1.8c-1.9 0-3 1.6-3 3.6 0 1.5.5 2.4.9 3.9.3 1.2.4 2.4.6 3.6.1.9.5 1.6 1.1 1.6.8 0 .8-1.2 1-2.3.2-1.2.5-2.4 2.2-2.4s2 1.2 2.2 2.4c.2 1.1.2 2.3 1 2.3.6 0 1-.7 1.1-1.6.2-1.2.3-2.4.6-3.6.4-1.5.9-2.4.9-3.9 0-2-1.1-3.6-3-3.6-1.1 0-1.8.5-2.8.5s-1.7-.5-2.8-.5Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
