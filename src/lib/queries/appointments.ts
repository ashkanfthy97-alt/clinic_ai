import { requireSession } from "@/lib/session";
import { and, eq, gte, isNull, lt } from "drizzle-orm";

import { db } from "@/db";
import { appointments, patients, users } from "@/db/schema";
import { clinicDayRange } from "@/lib/clinic-time";

/**
 * Appointment queries shared by the receptionist dashboard and later profile
 * and calendar routes. All returned relations match the selected shape.
 */
export function createAppointmentQueries() {
  const columns = {
    id: appointments.id,
    patientId: appointments.patientId,
    dentistId: appointments.dentistId,
    startAt: appointments.startAt,
    endAt: appointments.endAt,
    status: appointments.status,
    reason: appointments.reason,
    notes: appointments.notes,
    cancelledAt: appointments.cancelledAt,
    cancellationReason: appointments.cancellationReason,
    deletedAt: appointments.deletedAt,
    createdAt: appointments.createdAt,
  };

  const withRelations = {
    ...columns,
    patient: {
      firstName: patients.firstName,
      lastName: patients.lastName,
      code: patients.code,
      phone: patients.phone,
    },
    dentist: {
      fullName: users.fullName,
      calendarColor: users.calendarColor,
    },
  };

  return {
    /** Today's appointments for a dentist, or all dentists for reception. */
    today: async (dentistId?: number, now = new Date()) => {
      const session = await requireSession();
      const { start, end } = clinicDayRange(now);
      const conditions = [
        gte(appointments.startAt, start),
        lt(appointments.startAt, end),
        eq(appointments.clinicId, session.clinicId),
        eq(patients.clinicId, session.clinicId),
        isNull(appointments.deletedAt),
        isNull(patients.deletedAt),
      ];
      if (dentistId != null) conditions.push(eq(appointments.dentistId, dentistId));

      return db
        .select(withRelations)
        .from(appointments)
        .innerJoin(patients, eq(appointments.patientId, patients.id))
        .innerJoin(users, eq(appointments.dentistId, users.id))
        .where(and(...conditions))
        .orderBy(appointments.startAt);
    },

    /** Appointments for a patient, including their history. */
    byPatient: async (patientId: number) => {
      const session = await requireSession();
      return db
        .select(withRelations)
        .from(appointments)
        .innerJoin(patients, eq(appointments.patientId, patients.id))
        .innerJoin(users, eq(appointments.dentistId, users.id))
        .where(and(eq(appointments.patientId, patientId), eq(appointments.clinicId, session.clinicId), eq(patients.clinicId, session.clinicId), isNull(appointments.deletedAt)))
        .orderBy(appointments.startAt);
    },

    /** Week range uses [start, end) to avoid double-counting boundary slots. */
    calendarWeek: async (weekStart: Date, weekEnd: Date, dentistId?: number) => {
      const session = await requireSession();
      const conditions = [
        gte(appointments.startAt, weekStart),
        lt(appointments.startAt, weekEnd),
        eq(appointments.clinicId, session.clinicId),
        eq(patients.clinicId, session.clinicId),
        isNull(appointments.deletedAt),
        isNull(patients.deletedAt),
      ];
      if (dentistId != null) conditions.push(eq(appointments.dentistId, dentistId));

      return db
        .select({
          id: appointments.id,
          patientId: appointments.patientId,
          startAt: appointments.startAt,
          endAt: appointments.endAt,
          status: appointments.status,
          reason: appointments.reason,
          patient: {
            firstName: patients.firstName,
            lastName: patients.lastName,
            code: patients.code,
          },
          dentist: {
            id: users.id,
            fullName: users.fullName,
            calendarColor: users.calendarColor,
          },
        })
        .from(appointments)
        .innerJoin(patients, eq(appointments.patientId, patients.id))
        .innerJoin(users, eq(appointments.dentistId, users.id))
        .where(and(...conditions))
        .orderBy(appointments.startAt);
    },
  };
}
