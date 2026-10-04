import type { ComponentProps, ReactNode } from "react";

import { cx } from "@/lib/cx";

type Variant = "neutral" | "info" | "success" | "warning" | "danger";

const variants: Record<Variant, string> = {
  neutral: "bg-sunken text-muted",
  info: "bg-primary-tint text-primary",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
};

type BadgeProps = ComponentProps<"span"> & {
  variant?: Variant;
  /** leading status dot — status never relies on color alone (§4.5) */
  dot?: string; // full bg-* class, e.g. "bg-success"
  children: ReactNode;
};

export function Badge({ variant = "neutral", dot, className, children, ...props }: BadgeProps) {
  return (
    <span
      {...props}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap",
        variants[variant],
        className,
      )}
    >
      {dot ? <span aria-hidden className={cx("size-2 rounded-full", dot)} /> : null}
      {children}
    </span>
  );
}
