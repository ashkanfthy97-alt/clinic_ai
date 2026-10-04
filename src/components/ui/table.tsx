import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <table
      {...props}
      className={cx("w-full border-collapse text-start", className)}
    />
  );
}

/** 56px rows, hairline separators, hover well (DESIGN.md §8). */
export function Row({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      {...props}
      className={cx(
        "border-b border-hairline transition-colors hover:bg-sunken",
        className,
      )}
    />
  );
}

export function HeadCell({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      {...props}
      className={cx(
        "text-meta px-4 pb-2 font-medium text-muted text-start",
        className,
      )}
    />
  );
}

export function Cell({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      {...props}
      className={cx(
        "h-14 px-4 text-[15px] text-ink align-middle",
        className,
      )}
    />
  );
}
