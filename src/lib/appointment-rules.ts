export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

export type AppointmentAction = "confirm" | "check-in" | "cancel" | "no-show";
export type AppointmentMutation = AppointmentAction | "reschedule" | "edit";

/** Authoritative state rules shared by staff UI and assistant tools. */
export function canMutateAppointment(state: { status: AppointmentStatus; startAt: Date; checkedIn: boolean }, action: AppointmentMutation, now = new Date()): boolean {
  if (action === "reschedule" || action === "edit") return (state.status === "scheduled" || state.status === "confirmed") && !state.checkedIn;
  if (!canApplyAppointmentAction(state.status, action)) return false;
  if ((action === "cancel" || action === "no-show") && state.checkedIn) return false;
  if (action === "confirm" && state.startAt <= now) return false;
  if (action === "no-show" && state.startAt > now) return false;
  return true;
}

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
