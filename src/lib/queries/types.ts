import type { Appointment } from "@/db/schema";

/**
 * Extended appointment with patient info joined (used in receiving/arriving tables).
 * Kept minimal; patient overview data uses the inferred patient query shape.
 */
export type AppointmentWithPatientName = Appointment & {
  patient: {
    firstName: string;
    lastName: string;
    code: string;
    phone: string;
  };
  dentist: {
    fullName: string;
    calendarColor: string | null;
  };
};
