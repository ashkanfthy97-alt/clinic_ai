"use client";

import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

/**
 * Search field with leading icon. Icon sits at the logical start
 * (right in RTL) via inset-inline-start.
 */
export function SearchInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <div className="relative w-full">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center"
      >
        {/* magnifier */}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-faint">
          <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </span>
      <input
        type="search"
        {...props}
        className={cx(
          "h-11 w-full rounded-full border border-hairline bg-surface ps-10 pe-4 text-[15px] text-ink",
          "placeholder:text-faint transition-colors",
          "hover:border-muted/40 focus:border-primary focus:outline-none",
          className,
        )}
      />
    </div>
  );
}
