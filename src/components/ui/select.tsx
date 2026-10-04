import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

/**
 * Native select, styled. Chevron is a pure-CSS triangle positioned at the
 * logical end (left side in RTL) via logical property.
 */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        {...props}
        className={cx(
          "h-12 w-full appearance-none rounded-[10px] border border-hairline bg-surface px-3.5 pe-9 text-[15px] text-ink",
          "transition-colors hover:border-muted/40 focus:border-primary focus:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "aria-[invalid=true]:border-danger",
          className,
        )}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 end-3 flex items-center"
      >
        <span className="block size-2 border-b-2 border-e-2 border-muted/70 rotate-[-45deg]" />
      </span>
    </div>
  );
}
