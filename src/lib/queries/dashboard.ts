import { getPatientSession } from "@/lib/patient-session";
import { t } from "@/lib/i18n";
import { getSession, requireSession } from "@/lib/session";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
} from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import {
  appointments,
  auditLog,
  clinicMemberships,
  medicalHistories,
  patients,
  treatmentRecords,
  users,
} from "@/db/schema";
import { clinicDayRange } from "@/lib/clinic-time";
import { createAppointmentQueries } from "@/lib/queries/appointments";

const ACTIVE_APPOINTMENT_STATUSES = ["scheduled", "confirmed"] as const;

export type AppointmentOptions = {
  patients: Array<{ id: number; firstName: string; lastName: string; code: string }>;
  dentists: Array<{ id: number; fullName: string; calendarColor: string | null }>;
  now: Date;
};

/** Shared between the app shell's booking button and the receptionist dashboard. */
export const getAppointmentOptions = cache(async (): Promise<AppointmentOptions> => {
  const session = await requireSession();
  const now = new Date();
  const [patientOptions, dentistOptions] = await Promise.all([
    db
      .select({
        id: patients.id,
        firstName: patients.firstName,
        lastName: patients.lastName,
        code: patients.code,
      })
      .from(patients)
      .where(and(eq(patients.clinicId, session.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt)))
      .orderBy(patients.lastName, patients.firstName)
      .limit(500),
    db
      .select({ id: users.id, fullName: users.fullName, calendarColor: users.calendarColor })
      .from(users)
      .innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, session.clinicId), eq(clinicMemberships.status, "active")))
      .where(and(eq(users.role, "doctor"), eq(users.isActive, true)))
      .orderBy(users.fullName),
  ]);

  return { patients: patientOptions, dentists: dentistOptions, now };
});

/** Minimal active dentist list for receptionist calendar filtering. */
export const getCalendarDentists = cache(async () => {
  const staff = await getSession();
  const patient = staff ? null : await getPatientSession();
  if (!staff && !patient) throw new Error(t.a11y.unauthorized);
  const clinicId = staff?.clinicId ?? patient!.clinicId;
  return db
    .select({ id: users.id, fullName: users.fullName, calendarColor: users.calendarColor })
    .from(users)
    .innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active")))
    .where(and(eq(users.role, "doctor"), eq(users.isActive, true)))
    .orderBy(users.fullName);
});

/** All receptionist dashboard data, with one appointment read for the day and look-ahead. */
export async function getReceptionistDashboardData(now = new Date()) {
  const session = await requireSession();
  const { start: dayStart, end: dayEnd } = clinicDayRange(now);
  const lookAheadEnd = new Date(dayEnd.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [appointmentsInRange, options] = await Promise.all([
    db
      .select({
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
      })
      .from(appointments)
      .innerJoin(patients, eq(appointments.patientId, patients.id))
      .innerJoin(users, eq(appointments.dentistId, users.id))
      .where(
        and(
          gte(appointments.startAt, dayStart),
          lt(appointments.startAt, lookAheadEnd),
          eq(appointments.clinicId, session.clinicId),
          eq(patients.clinicId, session.clinicId),
          isNull(appointments.deletedAt),
          isNull(patients.deletedAt),
        ),
      )
      .orderBy(appointments.startAt),
    getAppointmentOptions(),
  ]);

  const appointmentIds = appointmentsInRange.map(({ id }) => String(id));
  const checkIns = appointmentIds.length
    ? await db
        .select({ entityId: auditLog.entityId })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.entity, "appointments"),
            eq(auditLog.clinicId, session.clinicId),
            eq(auditLog.action, "appointment.check-in"),
            inArray(auditLog.entityId, appointmentIds),
          ),
        )
    : [];
  const checkedInIds = new Set(checkIns.map(({ entityId }) => entityId));

  const withCheckIn = appointmentsInRange.map((appointment) => ({
    ...appointment,
    checkedIn: checkedInIds.has(String(appointment.id)),
  }));
  const today = withCheckIn.filter(
    ({ startAt, status }) =>
      startAt >= dayStart &&
      startAt < dayEnd &&
      ACTIVE_APPOINTMENT_STATUSES.some((activeStatus) => activeStatus === status),
  );

  return {
    today,
    pendingConfirmations: withCheckIn.filter(
      ({ startAt, status }) => status === "scheduled" && startAt >= now,
    ),
    ...options,
    dayStart,
    dayEnd,
    now,
  };
}

/** Doctor-specific schedule, medical alerts, and recent treatment records. */
export async function getDoctorDashboardData(dentistId: number, now = new Date()) {
  const session = await requireSession();
  const { start: dayStart, end: dayEnd } = clinicDayRange(now);
  const appointments = createAppointmentQueries();

  const [today, recentTreatments] = await Promise.all([
    appointments.today(dentistId, now),
    db
      .select({
        id: treatmentRecords.id,
        performedAt: treatmentRecords.performedAt,
        procedure: treatmentRecords.procedure,
        toothRef: treatmentRecords.toothRef,
        patientId: patients.id,
        patientFirstName: patients.firstName,
        patientLastName: patients.lastName,
        patientCode: patients.code,
      })
      .from(treatmentRecords)
      .innerJoin(patients, eq(treatmentRecords.patientId, patients.id))
      .where(
        and(
          eq(treatmentRecords.dentistId, dentistId),
          eq(treatmentRecords.clinicId, session.clinicId),
          eq(patients.clinicId, session.clinicId),
          isNull(patients.deletedAt),
        ),
      )
      .orderBy(desc(treatmentRecords.performedAt))
      .limit(5),
  ]);

  const patientIds = [...new Set(
    today
      .filter(({ status }) => status === "scheduled" || status === "confirmed")
      .map(({ patientId }) => patientId),
  )];
  const alerts = patientIds.length
    ? await db
        .select({
          patientId: patients.id,
          firstName: patients.firstName,
          lastName: patients.lastName,
          code: patients.code,
          phone: patients.phone,
          alert: medicalHistories.alerts,
        })
        .from(patients)
        .innerJoin(medicalHistories, eq(patients.id, medicalHistories.patientId))
        .where(
          and(
            inArray(patients.id, patientIds),
            eq(patients.clinicId, session.clinicId),
            eq(medicalHistories.clinicId, session.clinicId),
            isNull(patients.deletedAt),
            isNotNull(medicalHistories.alerts),
          ),
        )
        .orderBy(patients.lastName, patients.firstName)
    : [];

  return {
    today,
    alerts: alerts.filter(({ alert }) => Boolean(alert?.trim())),
    recentTreatments,
    dayStart,
    dayEnd,
    now,
  };
}
