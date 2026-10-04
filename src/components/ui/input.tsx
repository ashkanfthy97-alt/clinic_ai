import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={cx(
        "h-12 w-full rounded-[10px] border border-hairline bg-surface px-3.5 text-[15px] text-ink",
        "placeholder:text-faint transition-colors",
        "hover:border-muted/40 focus:border-primary focus:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        // Persian renders smaller — same reasoning as the type scale
        "aria-[invalid=true]:border-danger",
        className,
      )}
    />
  );
}
