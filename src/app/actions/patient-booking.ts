"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { appointments, auditLog, patientAccounts, patients, users } from "@/db/schema";
import { findExactAvailableSlot } from "@/lib/availability";
import { clinicDayRange, parseClinicDateTimeLocal } from "@/lib/clinic-time";
import { t } from "@/lib/i18n";
import { getPatientSession } from "@/lib/patient-session";
import { getAvailableSlotsForDoctor } from "@/lib/queries/availability";

export type PatientBookingState = { error?: string; success?: string };

export async function bookPatientAppointment(_previous: PatientBookingState, formData: FormData): Promise<PatientBookingState> {
  const session = await getPatientSession();
  if (!session) return { error: t.appointment.errors.noSession };
  const dentistId = Number(formData.get("dentistId"));
  const startAt = parseClinicDateTimeLocal(String(formData.get("slotStart") ?? ""));
  if (!Number.isSafeInteger(dentistId) || dentistId <= 0 || !startAt || startAt <= new Date()) {
    return { error: t.portal.bookFailed };
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [doctor] = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.id, dentistId), eq(users.role, "doctor"), eq(users.isActive, true)))
        .for("update").limit(1);
      if (!doctor) return false;
      const [patient] = await tx.select({ id: patients.id }).from(patients)
        .where(and(eq(patients.id, session.patientId), eq(patients.status, "active"), isNull(patients.deletedAt)))
        .limit(1);
      const [account] = await tx.select({ id: patientAccounts.id }).from(patientAccounts)
        .where(eq(patientAccounts.patientId, session.patientId)).limit(1);
      if (!patient || !account) return false;

      const { start: dayStart, end: dayEnd } = clinicDayRange(startAt);
      const candidates = await getAvailableSlotsForDoctor(dentistId, dayStart, dayEnd, tx);
      const slot = findExactAvailableSlot(candidates, startAt);
      if (!slot) return false;
      const [created] = await tx.insert(appointments).values({
        patientId: session.patientId,
        dentistId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        status: "scheduled",
      }).returning({ id: appointments.id });
      await tx.insert(auditLog).values({
        patientAccountId: account.id,
        action: "patient.appointment.create",
        entity: "appointments",
        entityId: String(created.id),
        diff: JSON.stringify({ dentistId, startAt: slot.startAt, endAt: slot.endAt }),
      });
      return true;
    });
    if (!outcome) return { error: t.portal.bookFailed };
    revalidatePath("/portal");
    revalidatePath("/portal/calendar");
    revalidatePath("/portal/appointments");
    revalidatePath("/appointments");
    return { success: t.portal.booked };
  } catch {
    return { error: t.portal.bookFailed };
  }
}
