import "server-only";
import { and, desc, eq, isNull, inArray, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, appointmentStatusHistory, patientIdentities, clinicPatientProfiles, clinicPractitioners, dentalTreatments, auditEvents, clinics } from "@/db/schema";
import { createOnlineBookingInTransaction } from "@/lib/appointments/booking";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import { verifiedClinicalPractitioner } from "@/lib/clinical/verified-practitioner";
import { requireClinicalAccess, type ClinicalActor } from "@/lib/clinical/access";
import { decryptClinicalValue, encryptClinicalValue } from "@/lib/clinical/records";
import { getOrCreatePatient, normalizeIranianMobile } from "@/lib/patients/phone";
import { toChartNumber } from "./numbering";
import { normalizeDirectorySearch, matchingDirectoryPage } from "./directory-search";

export type PatientProfile = { firstName: string; lastName: string; phone: string; email: string; birthDate: string; gender: string; address: string; emergencyName: string; emergencyPhone: string; notes: string; allergies: string; conditions: string; medications: string; alerts: string };
export const blankProfile: PatientProfile = { firstName: "", lastName: "", phone: "", email: "", birthDate: "", gender: "", address: "", emergencyName: "", emergencyPhone: "", notes: "", allergies: "", conditions: "", medications: "", alerts: "" };
function validProfile(input: unknown): PatientProfile {
  if (!input || typeof input !== "object") throw new Error("Invalid patient");
  const result = { ...blankProfile };
  for (const key of Object.keys(result) as (keyof PatientProfile)[]) {
    const value = (input as PatientProfile)[key];
    if (typeof value !== "string" || value.length > (key === "notes" ? 12000 : 2000)) throw new Error("Invalid patient");
    result[key] = value.trim();
  }
  const phone = normalizeIranianMobile(result.phone);
  if (!phone || !result.firstName || !result.lastName || (result.gender && !["female", "male", "other"].includes(result.gender)) || (result.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(result.birthDate))) throw new Error("Invalid patient");
  result.phone = phone;
  return result;
}
export type PatientListOptions = { patientId?: string; patientIds?: string[]; limit?: number; offset?: number; query?: string };
export async function listClinicPatients(scope: AuthorizedClinicScope, options: PatientListOptions = {}) {
  await assertClinicScope(scope, ["doctor", "receptionist"]);
  let ids = options.patientId ? [options.patientId] : options.patientIds;
  if (ids && (ids.length > 1000 || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id)))) throw new Error("Invalid patient filter");
  if (ids?.length === 0) return [];
  const limit = options.patientId ? 1 : ids ? ids.length : Math.min(500, Math.max(1, options.limit ?? 500)), offset = Math.max(0, options.offset ?? 0);
  if (!Number.isSafeInteger(limit) || !Number.isSafeInteger(offset)) throw new Error("Invalid patient pagination");
  const search = normalizeDirectorySearch((options.query ?? "").slice(0, 120));
  if (!ids && search) {
    // Search encrypted demographics on the server, across the entire tenant directory.
    // Never return decrypted nonmatching profiles to the browser or search clinical fields.
    ids = await matchingDirectoryPage(async (scanOffset, scanLimit) => {
      const result = await db.execute<{ patientId: string; code: string | null; ciphertext: string | null }>(sql`
        SELECT d.patient_id AS "patientId", p.code, p.profile_ciphertext AS ciphertext FROM (
          SELECT patient_id, created_at FROM clinic_patient_profiles WHERE clinic_id=${scope.clinicId} AND deleted_at IS NULL
          UNION ALL
          SELECT patient_id, min(created_at) AS created_at FROM appointments a WHERE clinic_id=${scope.clinicId}
            AND NOT EXISTS (SELECT 1 FROM clinic_patient_profiles p WHERE p.clinic_id=a.clinic_id AND p.patient_id=a.patient_id)
          GROUP BY patient_id
        ) d LEFT JOIN clinic_patient_profiles p ON p.clinic_id=${scope.clinicId} AND p.patient_id=d.patient_id AND p.deleted_at IS NULL
        ORDER BY d.created_at DESC, d.patient_id DESC LIMIT ${scanLimit} OFFSET ${scanOffset}`);
      return result.rows.map(row => {
        const profile = row.ciphertext ? JSON.parse(decryptClinicalValue(row.ciphertext)) as PatientProfile : blankProfile;
        return { id: row.patientId, text: `${profile.firstName} ${profile.lastName} ${profile.phone} ${row.code ?? `PAT-${row.patientId.slice(0, 8).toUpperCase()}`}` };
      });
    }, search, offset, limit);
    if (!ids.length) return [];
  }
  if (!ids) {
    const page = await db.execute<{ patientId: string }>(sql`
      SELECT patient_id AS "patientId" FROM (
        SELECT patient_id, created_at FROM clinic_patient_profiles WHERE clinic_id=${scope.clinicId} AND deleted_at IS NULL
        UNION ALL
        SELECT patient_id, min(created_at) AS created_at FROM appointments a WHERE clinic_id=${scope.clinicId}
          AND NOT EXISTS (SELECT 1 FROM clinic_patient_profiles p WHERE p.clinic_id=a.clinic_id AND p.patient_id=a.patient_id)
        GROUP BY patient_id
      ) directory ORDER BY created_at DESC, patient_id DESC LIMIT ${limit} OFFSET ${offset}`);
    ids = page.rows.map((row) => row.patientId);
    if (!ids.length) return [];
  }
  const profiles = await db.select().from(clinicPatientProfiles).where(and(eq(clinicPatientProfiles.clinicId, scope.clinicId), isNull(clinicPatientProfiles.deletedAt), ...(ids ? [inArray(clinicPatientProfiles.patientId, ids)] : []))).orderBy(desc(clinicPatientProfiles.createdAt)).limit(ids.length);
  const encounters = await db.select({ patientId: appointments.patientId, startsAt: appointments.startsAt, status: appointments.status }).from(appointments).where(and(eq(appointments.clinicId, scope.clinicId), ...(ids ? [inArray(appointments.patientId, ids)] : []))).orderBy(desc(appointments.startsAt));
  const assigned = scope.role === "doctor" ? await db.select({ patientId: appointments.patientId }).from(appointments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, appointments.clinicId))).innerJoin(clinics, eq(clinics.id, appointments.clinicId)).where(and(eq(appointments.clinicId, scope.clinicId), eq(clinicPractitioners.userId, scope.userId), verifiedClinicalPractitioner(), inArray(appointments.status, ["confirmed", "arrived", "completed"]))) : [];
  const authorizedPatients = new Set(assigned.map((row) => row.patientId));
  const mapped = profiles.map((row) => {
    const profile = JSON.parse(decryptClinicalValue(row.profileCiphertext)) as PatientProfile;
    // Receptionists receive safety alerts and demographics, never private history.
    if (scope.role === "receptionist" || !authorizedPatients.has(row.patientId)) { profile.allergies = ""; profile.conditions = ""; profile.medications = ""; }
    return { id: row.id, patientId: row.patientId, code: row.code, status: row.status, createdAt: row.createdAt.toISOString(), profile, visits: encounters.filter((entry) => entry.patientId === row.patientId).map((entry) => ({ ...entry, startsAt: entry.startsAt.toISOString() })) };
  });
  const known = new Set(mapped.map((row) => row.patientId));
  for (const encounter of encounters) if (!known.has(encounter.patientId)) {
    known.add(encounter.patientId);
    mapped.push({ id: encounter.patientId, patientId: encounter.patientId, code: `PAT-${encounter.patientId.slice(0, 8).toUpperCase()}`, status: "active", createdAt: encounter.startsAt.toISOString(), profile: { ...blankProfile, firstName: "بیمار", lastName: "رزرو آنلاین" }, visits: encounters.filter((entry) => entry.patientId === encounter.patientId).map((entry) => ({ ...entry, startsAt: entry.startsAt.toISOString() })) });
  }
  return mapped;
}
export async function saveClinicPatient(scope: AuthorizedClinicScope, input: unknown, patientId?: string, appointmentId?: string) {
  await assertClinicScope(scope, ["doctor", "receptionist"]);
  const profile = validProfile(input);
  const identity = await getOrCreatePatient(profile.phone);
  if (patientId && identity.id !== patientId) throw new AuthorizationError();
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["doctor", "receptionist"], tx, true);
    const [existing] = await tx.select().from(clinicPatientProfiles).where(and(eq(clinicPatientProfiles.clinicId, scope.clinicId), eq(clinicPatientProfiles.patientId, identity.id))).for("update").limit(1);
    if (patientId && !existing) {
      const [visit] = await tx.select({ id: appointments.id }).from(appointments).where(and(eq(appointments.clinicId, scope.clinicId), eq(appointments.patientId, patientId))).limit(1);
      if (!visit) throw new AuthorizationError();
    }
    if (scope.role === "receptionist") {
      const previous = existing ? JSON.parse(decryptClinicalValue(existing.profileCiphertext)) as PatientProfile : blankProfile;
      profile.allergies = previous.allergies; profile.conditions = previous.conditions; profile.medications = previous.medications;
    } else {
      const previous = existing ? JSON.parse(decryptClinicalValue(existing.profileCiphertext)) as PatientProfile : blankProfile;
      if (!appointmentId) for (const key of ["allergies", "conditions", "medications"] as const) {
        if (!profile[key]) profile[key] = previous[key];
      }
      if (["allergies", "conditions", "medications"].some((key) => profile[key as keyof PatientProfile] !== previous[key as keyof PatientProfile])) {
        if (!appointmentId) throw new AuthorizationError();
        await requireClinicalAccess(scope, identity.id, scope.clinicId, "write_note", tx, true, { appointmentId, lock: true });
      }
    }
    const values = { profileCiphertext: encryptClinicalValue(JSON.stringify(profile)), updatedAt: new Date() };
    const [row] = existing ? await tx.update(clinicPatientProfiles).set(values).where(eq(clinicPatientProfiles.id, existing.id)).returning() : await tx.insert(clinicPatientProfiles).values({ ...values, clinicId: scope.clinicId, patientId: identity.id, code: `PAT-${identity.id.slice(0, 8).toUpperCase()}` }).returning();
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "patient.profile.saved", targetType: "clinic_patient_profile", targetId: row.id, metadata: {} });
    return { patientId: identity.id, code: row.code };
  });
}
export async function listDentalTreatments(actor: ClinicalActor, patientId: string, clinicId: string, appointmentId?: string) {
  const auth = await requireClinicalAccess(actor, patientId, clinicId, "read_records", db, false, appointmentId ? { appointmentId, lock: false } : undefined);
  const rows = await db.select({ id: dentalTreatments.id, toothRef: dentalTreatments.toothRef, contentCiphertext: dentalTreatments.contentCiphertext, performedAt: dentalTreatments.performedAt, deliveryStatus: dentalTreatments.deliveryStatus, practitionerId: dentalTreatments.practitionerId, dentistName: clinicPractitioners.displayName }).from(dentalTreatments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, dentalTreatments.practitionerId), eq(clinicPractitioners.clinicId, dentalTreatments.clinicId))).where(and(eq(dentalTreatments.clinicId, clinicId), eq(dentalTreatments.patientId, patientId), ...(auth.practitionerId ? [eq(dentalTreatments.practitionerId, auth.practitionerId)] : []))).orderBy(desc(dentalTreatments.performedAt)).limit(100);
  return rows.map(({ contentCiphertext, ...row }) => ({ ...row, ...JSON.parse(decryptClinicalValue(contentCiphertext)) as { procedure: string; notes: string }, performedAt: row.performedAt.toISOString() }));
}
export async function completeDentalTreatment(scope: AuthorizedClinicScope, input: { patientId: string; appointmentId: string; procedure: string; notes: string; toothRef: number | null }) {
  if (!input.procedure?.trim() || input.procedure.length > 255 || typeof input.notes !== "string" || input.notes.length > 12000 || (input.toothRef !== null && toChartNumber(input.toothRef) === null)) throw new Error("Invalid treatment");
  return db.transaction(async (tx) => {
    const auth = await requireClinicalAccess(scope, input.patientId, scope.clinicId, "write_dental_chart", tx, true, { appointmentId: input.appointmentId, lock: true });
    const [row] = await tx.insert(dentalTreatments).values({ clinicId: scope.clinicId, patientId: input.patientId, appointmentId: input.appointmentId, practitionerId: auth.practitionerId!, toothRef: input.toothRef, contentCiphertext: encryptClinicalValue(JSON.stringify({ procedure: input.procedure.trim(), notes: input.notes.trim() })), deliveryStatus: "unconfigured" }).returning({ id: dentalTreatments.id });
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "dental.treatment.completed", targetType: "dental_treatment", targetId: row.id, metadata: {} });
    return { id: row.id, deliveryStatus: "unconfigured" as const };
  });
}
export type AppointmentListOptions = { patientId?: string; from?: Date; through?: Date; doctorName?: string };
export async function clinicDentalDashboard(scope: AuthorizedClinicScope, options: AppointmentListOptions = {}) {
  await assertClinicScope(scope, ["doctor", "receptionist"]);
  const rows = await db.select({ appointmentId: appointments.id, patientId: appointments.patientId, referenceCode: appointments.referenceCode, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status, dentistName: clinicPractitioners.displayName, specialty: clinicPractitioners.specialty }).from(appointments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, appointments.clinicId))).where(and(eq(appointments.clinicId, scope.clinicId), ...(options.patientId ? [eq(appointments.patientId, options.patientId)] : []), ...(options.from ? [gte(appointments.startsAt, options.from)] : []), ...(options.through ? [lt(appointments.startsAt, options.through)] : []), ...(options.doctorName ? [eq(clinicPractitioners.displayName, options.doctorName)] : []), ...(scope.role === "doctor" ? [eq(clinicPractitioners.userId, scope.userId)] : []))).orderBy(desc(appointments.startsAt));
  return rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() }));
}
export async function recentDoctorTreatments(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, ["doctor"]);
  const rows = await db.select({ id: dentalTreatments.id, patientId: dentalTreatments.patientId, toothRef: dentalTreatments.toothRef, performedAt: dentalTreatments.performedAt, contentCiphertext: dentalTreatments.contentCiphertext }).from(dentalTreatments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, dentalTreatments.practitionerId), eq(clinicPractitioners.clinicId, dentalTreatments.clinicId))).innerJoin(clinics, eq(clinics.id, dentalTreatments.clinicId)).where(and(eq(dentalTreatments.clinicId, scope.clinicId), eq(clinicPractitioners.userId, scope.userId), verifiedClinicalPractitioner())).orderBy(desc(dentalTreatments.performedAt)).limit(10);
  return rows.map(({ contentCiphertext, ...row }) => ({ ...row, ...JSON.parse(decryptClinicalValue(contentCiphertext)) as { procedure: string; notes: string } }));
}
export async function ownClinicProfile(patientId: string, clinicId: string) {
  const [row] = await db.select({ code: clinicPatientProfiles.code, profileCiphertext: clinicPatientProfiles.profileCiphertext, clinicName: clinics.name }).from(clinicPatientProfiles).innerJoin(clinics, eq(clinics.id, clinicPatientProfiles.clinicId)).where(and(eq(clinicPatientProfiles.patientId, patientId), eq(clinicPatientProfiles.clinicId, clinicId), isNull(clinicPatientProfiles.deletedAt))).limit(1);
  return row ? { code: row.code, clinicName: row.clinicName, profile: JSON.parse(decryptClinicalValue(row.profileCiphertext)) as PatientProfile } : null;
}
export async function createStaffPatientBooking(scope: AuthorizedClinicScope, input: { patientId: string; branchId: string; practitionerId: string; serviceId: string; start: string; idempotencyKey: string }) {
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["doctor", "receptionist"], tx, true);
    const [profile] = await tx.select({ id: clinicPatientProfiles.id }).from(clinicPatientProfiles).where(and(eq(clinicPatientProfiles.clinicId, scope.clinicId), eq(clinicPatientProfiles.patientId, input.patientId), eq(clinicPatientProfiles.status, "active"), isNull(clinicPatientProfiles.deletedAt))).limit(1);
    const [identity] = await tx.select({ id: patientIdentities.id, phoneLookupHash: patientIdentities.phoneLookupHash }).from(patientIdentities).where(and(eq(patientIdentities.id, input.patientId), isNull(patientIdentities.disabledAt))).limit(1);
    const [practitioner] = await tx.select({ id: clinicPractitioners.id }).from(clinicPractitioners).where(and(eq(clinicPractitioners.id, input.practitionerId), eq(clinicPractitioners.clinicId, scope.clinicId), ...(scope.role === "doctor" ? [eq(clinicPractitioners.userId, scope.userId)] : []))).limit(1);
    if (!profile || !identity?.phoneLookupHash || !practitioner) throw new AuthorizationError();
    const result = await createOnlineBookingInTransaction(tx, { clinicId: scope.clinicId, branchId: input.branchId, practitionerId: input.practitionerId, serviceId: input.serviceId, start: input.start }, {...identity,phoneLookupHash:identity.phoneLookupHash}, input.idempotencyKey, { consentVersion: "staff-assisted-v1" });
    await tx.update(appointmentStatusHistory).set({ actorPatientId: null, actorUserId: scope.userId }).where(and(eq(appointmentStatusHistory.appointmentId, result.id), isNull(appointmentStatusHistory.actorUserId)));
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "appointment.staff.created", targetType: "appointment", targetId: result.id, metadata: {} });
    return { id: result.id, referenceCode: result.referenceCode, status: result.status };
  });
}

export async function getClinicPatient(scope: AuthorizedClinicScope, patientId: string) { return (await listClinicPatients(scope, { patientId }))[0] ?? null; }
