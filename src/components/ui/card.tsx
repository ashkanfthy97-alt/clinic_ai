import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

/** The only container in the product (DESIGN.md §8): radius 14, hairline, soft shadow. */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      {...props}
      className={cx(
        "rounded-[14px] border border-hairline bg-surface shadow-card",
        className,
      )}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      {...props}
      className={cx(
        "flex items-center justify-between gap-4 px-6 pt-5 pb-3",
        className,
      )}
    />
  );
}

/** Card title — h3 level (17px/600). */
export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 {...props} className={cx("text-h3 text-ink", className)} />;
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("px-6 pb-5", className)} />;
}
