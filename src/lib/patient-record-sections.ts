import type { AppointmentStatus } from "./appointment-rules";

export type PatientAppointmentForSections = {
  startAt: Date;
  status: AppointmentStatus;
};

/** Separates active future appointments from the patient's visit history. */
export function splitPatientAppointments<T extends PatientAppointmentForSections>(
  appointments: readonly T[],
  now = new Date(),
): { upcoming: T[]; history: T[] } {
  const upcoming: T[] = [];
  const history: T[] = [];

  for (const appointment of appointments) {
    if (
      appointment.startAt > now &&
      (appointment.status === "scheduled" || appointment.status === "confirmed")
    ) {
      upcoming.push(appointment);
    } else {
      history.push(appointment);
    }
  }

  upcoming.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  history.sort((a, b) => b.startAt.getTime() - a.startAt.getTime());
  return { upcoming, history };
}
