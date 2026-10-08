"use server";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { auditLog, patientAccounts, patients, treatmentRecords, users } from "@/db/schema";
import { createPatientAccessToken } from "@/lib/patient-access-token";
import { buildPatientPortalLink, sendN8nSms } from "@/lib/n8n-sms";
import { t } from "@/lib/i18n";
import { consumePatientRateLimit } from "@/lib/patient-rate-limit";
import { getSession } from "@/lib/session";
import { toChartNumber } from "@/lib/dental-numbering";

export type PatientPortalActionState = { error?: string; success?: string; treatmentSaved?: boolean; treatmentId?: number };

function baseUrl() {
  return process.env.APP_BASE_URL || (process.env.NODE_ENV !== "production" ? "http://localhost:3000" : "");
}

export async function sendPatientPortalInvite(patientIdValue: number): Promise<PatientPortalActionState> {
  const session = await getSession();
  if (!session) return { error: t.appointment.errors.noSession };
  if (session.role !== "receptionist" && session.role !== "doctor") return { error: t.appointment.errors.forbidden };
  const patientId = Number(patientIdValue);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) return { error: t.patient.errors.invalid };
  const [patient] = await db.select({ id: patients.id, phone: patients.phone, activatedAt: patientAccounts.activatedAt })
    .from(patients).leftJoin(patientAccounts, and(eq(patientAccounts.patientId, patients.id), eq(patientAccounts.clinicId, session.clinicId)))
    .where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
  if (!patient) return { error: t.patient.errors.invalid };
  if (patient.activatedAt) return { error: t.portal.alreadyActive };
  if (!await consumePatientRateLimit(`sms:activation:${patientId}`, 3, 60 * 60 * 1000)) {
    return { error: t.portal.inviteRateLimited };
  }
  const token = await createPatientAccessToken(patientId, session.clinicId, "activation", session.userId);
  if (!token) return { error: t.portal.inviteFailed };
  const url = baseUrl();
  let portalUrl: string;
  try {
    if (!url) return { error: t.portal.inviteFailed };
    portalUrl = buildPatientPortalLink(token.rawToken, "activation", url);
  } catch {
    return { error: t.portal.inviteFailed };
  }
  const result = await sendN8nSms({ phone: patient.phone, template: "portal_invite", portalUrl });
  return result.ok ? { success: t.portal.inviteSent } : { error: t.portal.inviteFailed };
}

export async function completeTreatment(_previous: PatientPortalActionState, formData: FormData): Promise<PatientPortalActionState> {
  const session = await getSession();
  if (!session) return { error: t.appointment.errors.noSession };
  if (session.role !== "doctor") return { error: t.availability.errors.forbidden };
  const patientId = Number(formData.get("patientId"));
  const procedure = String(formData.get("procedure") ?? "").trim();
  const rawTooth = String(formData.get("toothRef") ?? "");
  const toothRef = rawTooth ? Number(rawTooth) : null;
  if (!Number.isSafeInteger(patientId) || patientId <= 0 || !procedure || procedure.length > 255 ||
    (toothRef !== null && (!Number.isSafeInteger(toothRef) || toChartNumber(toothRef) === null))) {
    return { error: t.portal.treatmentInvalid };
  }

  let created: { id: number; patientId: number } | null;
  try {
    created = await db.transaction(async (tx) => {
      const [doctor] = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.id, session.userId), eq(users.role, "doctor"), eq(users.isActive, true))).limit(1);
      const [patient] = await tx.select({ id: patients.id }).from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt)))
        .for("update").limit(1);
      if (!doctor || !patient) return null;
      const performedAt = new Date();
      const [record] = await tx.insert(treatmentRecords).values({ clinicId: session.clinicId, patientId, dentistId: doctor.id, procedure, toothRef, performedAt })
        .returning({ id: treatmentRecords.id });
      await tx.insert(auditLog).values({
        clinicId: session.clinicId,
        actorId: doctor.id,
        action: "treatment.complete",
        entity: "treatment_records",
        entityId: String(record.id),
        diff: JSON.stringify({ patientId, procedure, toothRef, performedAt }),
      });
      return { id: record.id, patientId };
    });
  } catch {
    return { error: t.portal.treatmentFailed };
  }
  if (!created) return { error: t.patient.errors.invalid };
  try {
    const portalLink = await sendTreatmentPortalLink(created.patientId, session.clinicId, session.userId);
    return portalLink.ok
      ? { success: t.portal.treatmentCompleted, treatmentSaved: true, treatmentId: created.id }
      : { error: t.portal.treatmentSavedSmsFailed, treatmentSaved: true, treatmentId: created.id };
  } catch {
    return { error: t.portal.treatmentSavedSmsFailed, treatmentSaved: true, treatmentId: created.id };
  }
}

export async function retryTreatmentPortalLink(treatmentIdValue: number): Promise<PatientPortalActionState> {
  const session = await getSession();
  if (!session) return { error: t.appointment.errors.noSession };
  if (session.role !== "doctor") return { error: t.availability.errors.forbidden };
  const treatmentId = Number(treatmentIdValue);
  if (!Number.isSafeInteger(treatmentId) || treatmentId <= 0) return { error: t.portal.inviteFailed };
  const [record] = await db.select({ id: treatmentRecords.id, patientId: treatmentRecords.patientId })
    .from(treatmentRecords).where(and(eq(treatmentRecords.id, treatmentId), eq(treatmentRecords.clinicId, session.clinicId), eq(treatmentRecords.dentistId, session.userId))).limit(1);
  const [completion] = record ? await db.select({ id: auditLog.id }).from(auditLog)
    .where(and(eq(auditLog.actorId, session.userId), eq(auditLog.entity, "treatment_records"),
      eq(auditLog.entityId, String(treatmentId)), eq(auditLog.action, "treatment.complete"))).limit(1) : [];
  if (!record || !completion) return { error: t.portal.inviteFailed };
  const result = await sendTreatmentPortalLink(record.patientId, session.clinicId, session.userId);
  return result.ok ? { success: t.portal.inviteSent, treatmentSaved: true, treatmentId } : { error: t.portal.treatmentSavedSmsFailed, treatmentSaved: true, treatmentId };
}

async function sendTreatmentPortalLink(patientId: number, clinicId: number, actorId: number) {
  if (!await consumePatientRateLimit(`sms:treatment:${patientId}`, 5, 60 * 60 * 1000)) {
    return { ok: false as const };
  }
  const [patient] = await db.select({ phone: patients.phone }).from(patients)
    .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
  if (!patient) return { ok: false as const };
  const token = await createPatientAccessToken(patientId, clinicId, "portal_access", actorId);
  const url = baseUrl();
  if (!token || !url) return { ok: false as const };
  let portalUrl: string;
  try { portalUrl = buildPatientPortalLink(token.rawToken, "portal_access", url); }
  catch { return { ok: false as const }; }
  const result = await sendN8nSms({ phone: patient.phone, template: "treatment_complete", portalUrl });
  return result.ok ? { ok: true as const } : { ok: false as const };
}
