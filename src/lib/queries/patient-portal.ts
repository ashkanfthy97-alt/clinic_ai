import { requirePatientSession } from "@/lib/patient-session";
import { t } from "@/lib/i18n";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";

import { db } from "@/db";
import { appointments, patients, toothRecords, treatmentRecords, users } from "@/db/schema";
import { toPatientBusySlots } from "@/lib/patient-calendar";

export async function getOwnPortalAppointments(patientId: number) {
  const session = await requirePatientSession();
  if (session.patientId !== patientId) throw new Error(t.a11y.forbidden);
  return db.select({
    id: appointments.id,
    startAt: appointments.startAt,
    endAt: appointments.endAt,
    status: appointments.status,
    reason: appointments.reason,
    dentistName: users.fullName,
  }).from(appointments)
    .innerJoin(users, eq(appointments.dentistId, users.id))
    .innerJoin(patients, and(eq(appointments.patientId, patients.id), eq(patients.clinicId, session.clinicId)))
    .where(and(eq(appointments.patientId, patientId), eq(appointments.clinicId, session.clinicId), eq(patients.clinicId, session.clinicId), isNull(appointments.deletedAt)))
    .orderBy(appointments.startAt);
}

export async function getOwnPortalChart(patientId: number) {
  const session = await requirePatientSession();
  if (session.patientId !== patientId) throw new Error(t.a11y.forbidden);
  const [teeth, treatments, profile] = await Promise.all([
    db.select({ fdiNumber: toothRecords.fdiNumber, status: toothRecords.status, updatedAt: toothRecords.updatedAt })
      .from(toothRecords).where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, session.clinicId))).orderBy(toothRecords.fdiNumber),
    db.select({ performedAt: treatmentRecords.performedAt, procedure: treatmentRecords.procedure, toothRef: treatmentRecords.toothRef, dentistName: users.fullName })
      .from(treatmentRecords).innerJoin(users, eq(treatmentRecords.dentistId, users.id))
      .where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, session.clinicId))).orderBy(desc(treatmentRecords.performedAt)),
    db.select({ firstName: patients.firstName, lastName: patients.lastName })
      .from(patients).where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1),
  ]);
  const seen = new Set<number>();
  const latestTreatments = treatments.filter((row) => {
    if (row.toothRef === null || seen.has(row.toothRef)) return false;
    seen.add(row.toothRef);
    return true;
  });
  return {
    teeth: teeth.map((tooth) => ({ ...tooth, note: null })),
    latestTreatments: latestTreatments.map((treatment) => ({
      toothRef: treatment.toothRef,
      procedure: treatment.procedure,
      performedAt: treatment.performedAt,
      notes: null,
    })),
    treatments,
    fullName: profile[0] ? `${profile[0].firstName} ${profile[0].lastName}` : "",
  };
}

export async function getPatientBusySlotsForDoctor(doctorId: number, from: Date, to: Date) {
  const session = await requirePatientSession();
  const rows = await db.select({ startAt: appointments.startAt, endAt: appointments.endAt, status: appointments.status })
    .from(appointments)
    .where(and(eq(appointments.dentistId, doctorId), eq(appointments.clinicId, session.clinicId), inArray(appointments.status, ["scheduled", "confirmed"]),
      isNull(appointments.deletedAt), lt(appointments.startAt, to), gte(appointments.endAt, from)));
  return toPatientBusySlots(rows);
}
