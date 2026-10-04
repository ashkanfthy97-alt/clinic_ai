import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      {...props}
      className={cx("text-meta block font-medium text-muted", className)}
    />
  );
}
