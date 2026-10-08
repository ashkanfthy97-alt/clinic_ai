import { requireSession } from "@/lib/session";
import { and, desc, eq, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { appointments, medicalHistories, patients, toothRecords, treatmentRecords, users } from "@/db/schema";

export const getPatientProfile = cache(async (patientId: number) => {
  const session = await requireSession();
  const [row] = await db
    .select({
      id: patients.id,
      code: patients.code,
      firstName: patients.firstName,
      lastName: patients.lastName,
      phone: patients.phone,
      status: patients.status,
      dateOfBirth: patients.dateOfBirth,
      gender: patients.gender,
      email: patients.email,
      address: patients.address,
      emergencyContactName: patients.emergencyContactName,
      emergencyContactPhone: patients.emergencyContactPhone,
      notes: patients.notes,
      createdAt: patients.createdAt,
      alerts: medicalHistories.alerts,
    })
    .from(patients)
    .leftJoin(medicalHistories, and(eq(patients.id, medicalHistories.patientId), eq(medicalHistories.clinicId, session.clinicId)))
    .where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), isNull(patients.deletedAt)))
    .limit(1);
  return row ?? null;
});

export const getPatientLatestVisits = cache(async (patientId: number) => {
  const session = await requireSession();
  return db
    .select({
      id: appointments.id,
      startAt: appointments.startAt,
      status: appointments.status,
      reason: appointments.reason,
      dentistName: users.fullName,
    })
    .from(appointments)
    .innerJoin(users, eq(appointments.dentistId, users.id))
    .innerJoin(patients, and(eq(appointments.patientId, patients.id), eq(patients.clinicId, session.clinicId)))
    .where(and(eq(appointments.patientId, patientId), eq(appointments.clinicId, session.clinicId), isNull(appointments.deletedAt)))
    .orderBy(desc(appointments.startAt))
    .limit(3);
});

export const getPatientAppointments = cache(async (patientId: number) => {
  const session = await requireSession();
  return db
    .select({
      id: appointments.id,
      status: appointments.status,
      startAt: appointments.startAt,
      endAt: appointments.endAt,
      reason: appointments.reason,
      cancellationReason: appointments.cancellationReason,
      dentistName: users.fullName,
    })
    .from(appointments)
    .innerJoin(users, eq(appointments.dentistId, users.id))
    .innerJoin(patients, and(eq(appointments.patientId, patients.id), eq(patients.clinicId, session.clinicId)))
    .where(and(eq(appointments.patientId, patientId), eq(appointments.clinicId, session.clinicId), isNull(appointments.deletedAt)))
    .orderBy(appointments.startAt);
});

export const getPatientTreatments = cache(async (patientId: number) => {
  const session = await requireSession();
  return db
    .select({
      id: treatmentRecords.id,
      performedAt: treatmentRecords.performedAt,
      procedure: treatmentRecords.procedure,
      notes: treatmentRecords.notes,
      toothRef: treatmentRecords.toothRef,
      dentistName: users.fullName,
    })
    .from(treatmentRecords)
    .innerJoin(users, eq(treatmentRecords.dentistId, users.id))
    .innerJoin(patients, and(eq(treatmentRecords.patientId, patients.id), eq(patients.clinicId, session.clinicId)))
    .where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, session.clinicId)))
    .orderBy(desc(treatmentRecords.performedAt));
});

export const getPatientDentalChart = cache(async (patientId: number) => {
  const session = await requireSession();
  const [teeth, treatments] = await Promise.all([
    db
      .select({
        fdiNumber: toothRecords.fdiNumber,
        status: toothRecords.status,
        note: toothRecords.note,
        updatedAt: toothRecords.updatedAt,
      })
      .from(toothRecords)
      .where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, session.clinicId)))
      .orderBy(toothRecords.fdiNumber),
    db
      .select({
        toothRef: treatmentRecords.toothRef,
        procedure: treatmentRecords.procedure,
        performedAt: treatmentRecords.performedAt,
        notes: treatmentRecords.notes,
      })
      .from(treatmentRecords)
      .where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, session.clinicId), isNotNull(treatmentRecords.toothRef)))
      .orderBy(desc(treatmentRecords.performedAt)),
  ]);
  const seen = new Set<number>();
  const latestTreatments = treatments.filter((treatment) => {
    if (treatment.toothRef === null || seen.has(treatment.toothRef)) return false;
    seen.add(treatment.toothRef);
    return true;
  });
  return { teeth, latestTreatments };
});

/**
 * Patient query helpers (DESIGN.md §5 step 14 + §7).
 * - list/search: returns patient details plus the safety alert for list views.
 * - profile: patient and safety alert fields for the shared staff profile.
 */
export function createPatientQueries() {
  const columns = {
    id: patients.id,
    code: patients.code,
    firstName: patients.firstName,
    lastName: patients.lastName,
    phone: patients.phone,
    status: patients.status,
    dateOfBirth: patients.dateOfBirth,
    gender: patients.gender,
    email: patients.email,
    address: patients.address,
    emergencyContactName: patients.emergencyContactName,
    emergencyContactPhone: patients.emergencyContactPhone,
    notes: patients.notes,
    createdAt: patients.createdAt,
  };

  return {
    /** List active patients or search by code, name, or phone. */
    search: async (q: string) => {
      const session = await requireSession();
      const term = q.trim() ? `%${q.trim()}%` : null;
      const conditions = [eq(patients.clinicId, session.clinicId), eq(medicalHistories.clinicId, session.clinicId), isNull(patients.deletedAt)];
      if (term) {
        conditions.push(
          or(
            ilike(patients.code, term),
            ilike(patients.firstName, term),
            ilike(patients.lastName, term),
            ilike(patients.phone, term),
          )!,
        );
      }
      return db
        .select({
          ...columns,
          alerts: medicalHistories.alerts,
        })
        .from(patients)
        .leftJoin(medicalHistories, eq(patients.id, medicalHistories.patientId))
        .where(and(...conditions))
        .orderBy(patients.lastName, patients.firstName)
        .limit(100);
    },

    /** Get a single patient by id with full history (for profile layout). */
    getById: getPatientProfile,

    latestVisits: getPatientLatestVisits,
  };
}
