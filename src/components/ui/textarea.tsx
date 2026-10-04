import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={cx(
        "min-h-24 w-full rounded-[10px] border border-hairline bg-surface px-3.5 py-2.5 text-[15px] leading-7 text-ink",
        "placeholder:text-faint transition-colors",
        "hover:border-muted/40 focus:border-primary focus:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "aria-[invalid=true]:border-danger",
        className,
      )}
    />
  );
}
