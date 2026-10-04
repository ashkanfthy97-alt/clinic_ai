import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

/**
 * Layout-shaped loading placeholder. Opacity pulse only — no shimmer
 * (DESIGN.md §4.4). Wrap server lists in <Suspense> with skeletons.
 */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      {...props}
      className={cx("motion-safe:animate-pulse rounded-[10px] bg-sunken", className)}
    />
  );
}
