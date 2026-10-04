import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cx } from "@/lib/cx";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium " +
  "transition-colors duration-150 select-none " +
  "disabled:opacity-45 disabled:pointer-events-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/* Heights: 44 default, 48 large, 36 small — touch-target rule (DESIGN.md §4.5) */
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[13.5px]",
  md: "h-11 px-4 text-[15px]",
  lg: "h-12 px-5 text-[16px]",
};

const variants: Record<Variant, string> = {
  // The one filled button per view (DESIGN.md §1.2)
  primary: "bg-primary text-white hover:bg-primary-hover",
  secondary: "border border-hairline bg-surface text-ink hover:bg-sunken",
  ghost: "text-primary hover:bg-primary-tint",
  danger: "bg-danger text-white hover:bg-danger/90",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cx(base, sizes[size], variants[variant], extra);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
};

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return <button {...props} className={buttonClasses(variant, size, className)} />;
}

/**
 * Link styled as a button. Renders an <a> via next/link so navigation
 * keeps client-side behavior.
 */
type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

export function ButtonLink({ variant = "primary", size = "md", className, ...props }: ButtonLinkProps) {
  return <Link {...props} className={buttonClasses(variant, size, className)} />;
}
