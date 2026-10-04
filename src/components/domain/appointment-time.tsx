import { time, timeRange } from "@/lib/format";
import { cx } from "@/lib/cx";

type Props = {
  startAt: Date;
  endAt: Date;
  className?: string;
};

/** Tabular-nums time formatting (DESIGN.md §2.5): Persian digits, tabular alignment. */
export function AppointmentTime({ startAt, endAt, className }: Props) {
  return (
    <time
      className={cx("nums text-body-lg", className)}
      dateTime={`${startAt.toISOString()}/${endAt.toISOString()}`}
    >
      {timeRange(startAt, endAt)}
    </time>
  );
}

type ShortProps = {
  startAt: Date;
  className?: string;
};

export function AppointmentShortTime({ startAt, className }: ShortProps) {
  return (
    <time className={cx("nums text-body-lg", className)} dateTime={startAt.toISOString()}>
      {time(startAt)}
    </time>
  );
}
