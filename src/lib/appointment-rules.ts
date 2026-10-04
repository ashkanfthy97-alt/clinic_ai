export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

export type AppointmentAction = "confirm" | "check-in" | "cancel" | "no-show";

const permittedStatuses: Record<AppointmentAction, readonly AppointmentStatus[]> = {
  confirm: ["scheduled"],
  "check-in": ["scheduled", "confirmed"],
  cancel: ["scheduled", "confirmed"],
  "no-show": ["scheduled", "confirmed"],
};

export function canApplyAppointmentAction(
  status: AppointmentStatus,
  action: AppointmentAction,
): boolean {
  return permittedStatuses[action].includes(status);
}

export function isValidAppointmentWindow(
  startAt: Date,
  endAt: Date,
  now = new Date(),
): boolean {
  return Number.isFinite(startAt.getTime()) &&
    Number.isFinite(endAt.getTime()) &&
    startAt > now &&
    endAt > startAt;
}
