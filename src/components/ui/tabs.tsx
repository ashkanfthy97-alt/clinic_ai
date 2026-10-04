"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cx } from "@/lib/cx";

/**
 * URL-driven tabs (IMPLEMENTATION.md §2): each tab is a real route,
 * active state from usePathname. Underline style per DESIGN.md §7.1.
 * On narrow screens the row scrolls horizontally (RTL-aware).
 */
export function Tabs({
  items,
  className,
}: {
  items: Array<{ href: string; label: string }>;
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <nav className={cx("overflow-x-auto", className)} aria-label="تب‌ها">
      <ul role="tablist" className="flex min-w-max items-center gap-6 border-b border-hairline">
        {items.map(({ href, label }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <li key={href} role="presentation">
              <Link
                href={href}
                role="tab"
                aria-selected={active}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "-mb-px inline-flex h-12 items-center border-b-2 px-1 text-[15px] font-medium transition-colors",
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export type TabItem = ReactNode;
