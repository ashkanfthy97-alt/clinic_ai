import type { AppointmentStatus } from "@/lib/status";

import { appointmentStatus } from "@/lib/status";
import { Badge } from "@/components/ui/badge";

type Props = {
  status: AppointmentStatus;
  className?: string;
  compact?: boolean;
};

const compactMark: Record<AppointmentStatus, string> = {
  scheduled: "◷",
  confirmed: "✓",
  completed: "✓",
  cancelled: "−",
  no_show: "!",
};

export function AppointmentStatusBadge({ status, className, compact = false }: Props) {
  const mapping = appointmentStatus[status];
  return (
    <Badge
      variant={mapping.badge}
      dot={compact ? undefined : mapping.dot}
      role={compact ? "img" : undefined}
      aria-label={mapping.label}
      title={mapping.label}
      className={compact ? `size-5 justify-center gap-0 p-0 text-[11px] leading-none ${className ?? ""}` : className}
    >
      {compact ? <><span aria-hidden="true">{compactMark[status]}</span><span className="sr-only">{mapping.label}</span></> : mapping.label}
    </Badge>
  );
}

export { appointmentStatus };
