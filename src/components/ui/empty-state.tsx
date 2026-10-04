import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

/**
 * Empty state (DESIGN.md §8): display-serif headline + one sentence +
 * one optional action. Calm by design — emptiness is a feature.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex flex-col items-center justify-center gap-2 px-6 py-12 text-center",
        className,
      )}
    >
      <p className="text-display text-ink">{title}</p>
      {description ? (
        <p className="max-w-sm text-[15px] text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
