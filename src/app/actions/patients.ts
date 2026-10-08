"use server";

import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { auditLog, medicalHistories, patients } from "@/db/schema";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";

export type PatientActionResult =
  | { ok: true; patientId?: number }
  | { ok: false; error: string };

function readText(formData: FormData, key: string, maxLength: number): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean.length <= maxLength ? clean : null;
}

function validPhone(phone: string): boolean {
  return /^[+\d\s().-]{7,40}$/.test(phone);
}

function parseBirthDate(value: string): Date | null | undefined {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  if (date > new Date()) return undefined;
  return date;
}

export async function createPatient(formData: FormData): Promise<PatientActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: t.patient.errors.noSession };
  if (session.role !== "receptionist") return { ok: false, error: t.patient.errors.forbidden };

  const firstName = readText(formData, "firstName", 80);
  const lastName = readText(formData, "lastName", 80);
  const phone = readText(formData, "phone", 40);
  const email = readText(formData, "email", 255);
  const address = readText(formData, "address", 2000);
  const gender = readText(formData, "gender", 20);
  const emergencyContactName = readText(formData, "emergencyContactName", 120);
  const emergencyContactPhone = readText(formData, "emergencyContactPhone", 40);
  const alerts = readText(formData, "alerts", 1000);
  const notes = readText(formData, "notes", 5000);
  const birthDateRaw = readText(formData, "dateOfBirth", 10);
  const dateOfBirth = birthDateRaw === null ? undefined : parseBirthDate(birthDateRaw);

  const fields = [firstName, lastName, phone, email, address, gender, emergencyContactName, emergencyContactPhone, alerts, notes, birthDateRaw];
  if (fields.some((value) => value === null) || !firstName || !lastName || !phone || !validPhone(phone) || dateOfBirth === undefined) {
    return { ok: false, error: t.patient.errors.invalid };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: t.patient.errors.invalidEmail };
  }
  if (emergencyContactPhone && !validPhone(emergencyContactPhone)) {
    return { ok: false, error: t.patient.errors.invalid };
  }
  if (gender && !["female", "male", "other"].includes(gender)) {
    return { ok: false, error: t.patient.errors.invalid };
  }

  try {
    const created = await db.transaction(async (tx) => {
      // Reserve the serial ID first, then derive a stable PAT-XXXX code from it.
      const [reserved] = await tx.insert(patients).values({
        clinicId: session.clinicId,
        code: `TMP-${randomUUID()}`,
        firstName,
        lastName,
        phone,
        email: email || null,
        address: address || null,
        gender: gender || null,
        dateOfBirth: dateOfBirth ?? null,
        emergencyContactName: emergencyContactName || null,
        emergencyContactPhone: emergencyContactPhone || null,
        notes: notes || null,
      }).returning({ id: patients.id });
      const code = `PAT-${String(reserved.id).padStart(4, "0")}`;
      await tx.update(patients).set({ code }).where(eq(patients.id, reserved.id));

      if (alerts) {
        await tx.insert(medicalHistories).values({
          clinicId: session.clinicId,
          patientId: reserved.id,
          alerts: alerts || null,
        });
      }
      await tx.insert(auditLog).values({
        actorId: session.userId,
        clinicId: session.clinicId,
        action: "patient.create",
        entity: "patients",
        entityId: String(reserved.id),
        diff: JSON.stringify({ code, firstName, lastName }),
      });
      return { id: reserved.id, code };
    });

    revalidatePath("/patients");
    revalidatePath("/dashboard");
    return { ok: true, patientId: created.id };
  } catch {
    return { ok: false, error: t.patient.errors.saveFailed };
  }
}

export async function updatePatientNotes(patientId: number, formData: FormData): Promise<PatientActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: t.patient.errors.noSession };
  if (session.role !== "doctor" && session.role !== "receptionist") {
    return { ok: false, error: t.patient.errors.forbidden };
  }
  if (!Number.isSafeInteger(patientId) || patientId <= 0) {
    return { ok: false, error: t.patient.errors.invalid };
  }
  const notes = readText(formData, "notes", 5000);
  if (notes === null) return { ok: false, error: t.patient.errors.invalid };

  try {
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(patients)
        .set({ notes: notes || null })
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), isNull(patients.deletedAt)))
        .returning({ id: patients.id });
      if (!row) return false;

      await tx.insert(auditLog).values({
        actorId: session.userId,
        clinicId: session.clinicId,
        action: "patient.notes.update",
        entity: "patients",
        entityId: String(patientId),
        diff: JSON.stringify({ changedFields: ["notes"] }),
      });
      return true;
    });
    if (!updated) return { ok: false, error: t.patient.errors.notFound };

    revalidatePath(`/patients/${patientId}`);
    revalidatePath("/patients");
    return { ok: true, patientId };
  } catch {
    return { ok: false, error: t.patient.errors.saveFailed };
  }
}
