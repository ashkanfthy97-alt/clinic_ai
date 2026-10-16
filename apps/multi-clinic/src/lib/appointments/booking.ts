import { parsePatientInsurance, type PatientInsurance } from "@/lib/insurance";
import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db/client";
import { appointmentRequests, appointmentStatusHistory, appointments, clinicBranches, clinicPractitioners, clinics, patientIdentities, practitionerBranches, serviceBranches, servicePractitioners, services, weeklySchedules } from "@/db/schema";
import { generateBookableSlots } from "@/lib/availability/generate";
import { encryptPatientPhone, normalizeIranianMobile, patientPhoneLookupHash } from "@/lib/patients/phone";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";

export class BookingError extends Error {}
export type VerifiedPatient = { id: string; phoneLookupHash: string };
function keyedHash(purpose: string, value: string) {
  const secret = process.env.PATIENT_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Patient services unavailable");
  return createHmac("sha256", secret).update(`${purpose}:${value}`).digest("hex");
}
export function tehranDate(instant: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const value = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${value.year}-${value.month}-${value.day}`;
}
function referenceCode() { return randomBytes(5).toString("hex").toUpperCase(); }
function bookingMatches(row: typeof appointments.$inferSelect, input: BookingInput, patient: VerifiedPatient, startsAt: Date) {
  return row.patientId === patient.id && row.patientLookupHash === patient.phoneLookupHash && row.clinicId === input.clinicId && row.branchId === input.branchId && row.practitionerId === input.practitionerId && row.serviceId === input.serviceId && row.startsAt.getTime() === startsAt.getTime() && JSON.stringify(row.insurance ? parsePatientInsurance(row.insurance) : null) === JSON.stringify(input.insurance ? parsePatientInsurance(input.insurance) : null);
}
function dbConstraint(error: unknown) {
  let current = error as { code?: string; cause?: unknown };
  for (let depth = 0; depth < 4 && current; depth++) {
    if (["23505", "23503", "23514"].includes(current.code ?? "")) return true;
    current = current.cause as typeof current;
  }
  return false;
}

type BookingInput = { clinicId: string; branchId: string; practitionerId: string; serviceId: string; start: string; insurance?: PatientInsurance };
type BookingOptions = { now?: Date; consentVersion: string };
type BookingTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function appointmentProposalFingerprint(proposal: { id: string; clinicId: string; branchId: string; serviceId: string | null; proposedPractitionerId: string | null; proposedStartsAt: Date | null; consentVersion: string; status: string }) {
  if (proposal.status !== "slot_proposed" || !proposal.serviceId || !proposal.proposedPractitionerId || !proposal.proposedStartsAt) return null;
  const canonical = JSON.stringify([proposal.id, proposal.clinicId, proposal.branchId, proposal.serviceId, proposal.proposedPractitionerId, proposal.proposedStartsAt.toISOString(), proposal.consentVersion, proposal.status]);
  return createHash("sha256").update(canonical).digest("hex");
}

export async function createOnlineBookingInTransaction(tx: BookingTx, input: BookingInput, patient: VerifiedPatient, idempotencyKey: string, options: BookingOptions) {
  if (!/^[0-9a-f-]{36}$/i.test(input.clinicId) || !/^[0-9a-f-]{36}$/i.test(input.branchId) || !/^[0-9a-f-]{36}$/i.test(input.practitionerId) || !/^[0-9a-f-]{36}$/i.test(input.serviceId) || typeof input.start !== "string" || input.start.length > 40 || !/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey) || !/^[a-zA-Z0-9._-]{3,64}$/.test(options.consentVersion)) throw new BookingError("اطلاعات رزرو کامل نیست.");
  const startsAt = new Date(input.start), now = options.now ?? new Date();
  if (!Number.isFinite(startsAt.getTime()) || startsAt <= now) throw new BookingError("این زمان در دسترس نیست.");
  const idem = keyedHash("booking", idempotencyKey);
      const [existing] = await tx.select().from(appointments).where(eq(appointments.idempotencyHash, idem)).limit(1);
      if (existing) {
        if (!bookingMatches(existing, input, patient, startsAt)) throw new BookingError("درخواست رزرو معتبر نیست.");
        return existing;
      }
      const [verified] = await tx.select({ id: patientIdentities.id, lookup: patientIdentities.phoneLookupHash }).from(patientIdentities).where(and(eq(patientIdentities.id, patient.id), eq(patientIdentities.phoneLookupHash, patient.phoneLookupHash), isNull(patientIdentities.disabledAt))).limit(1);
      if (!verified) throw new BookingError("نشست بیمار معتبر نیست.");
      const localDate = tehranDate(startsAt);
      const [usedQuota] = await tx.select({ id: appointments.id }).from(appointments).where(and(eq(appointments.patientLookupHash, patient.phoneLookupHash), eq(appointments.tehranDate, localDate))).limit(1);
      if (usedQuota) throw new BookingError("برای هر شماره همراه فقط یک رزرو آنلاین در روز تهران مجاز است.");
      // A practitioner row is shared by every branch; branch schedules alone
      // cannot serialize reservations for the same practitioner across branches.
      const [lockedPractitioner] = await tx.select({ id: clinicPractitioners.id }).from(clinicPractitioners).where(and(eq(clinicPractitioners.id, input.practitionerId), eq(clinicPractitioners.clinicId, input.clinicId))).for("update").limit(1);
      if (!lockedPractitioner) throw new BookingError("این زمان در دسترس نیست.");
      const locks = await tx.select({ id: weeklySchedules.id }).from(weeklySchedules).where(and(eq(weeklySchedules.clinicId, input.clinicId), eq(weeklySchedules.branchId, input.branchId), eq(weeklySchedules.active, true), or(isNull(weeklySchedules.practitionerId), eq(weeklySchedules.practitionerId, input.practitionerId)))).orderBy(weeklySchedules.id).for("update");
      if (locks.length === 0) throw new BookingError("این زمان در دسترس نیست.");
      const [replayed] = await tx.select().from(appointments).where(eq(appointments.idempotencyHash, idem)).limit(1);
      if (replayed) {
        if (!bookingMatches(replayed, input, patient, startsAt)) throw new BookingError("درخواست رزرو معتبر نیست.");
        return replayed;
      }
      const candidateSlots = await generateBookableSlots({ branchId: input.branchId, practitionerId: input.practitionerId, serviceId: input.serviceId, from: startsAt, through: new Date(startsAt.getTime() + 8 * 60 * 60_000), now, connection: tx });
      const candidate = candidateSlots.find((slot) => slot.start.getTime() === startsAt.getTime());
      if (!candidate) throw new BookingError("این زمان در دسترس نیست.");
      const [branch] = await tx.select().from(clinicBranches).innerJoin(clinics, eq(clinicBranches.clinicId, clinics.id)).where(and(eq(clinicBranches.id, input.branchId), eq(clinicBranches.clinicId, input.clinicId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).limit(1);
      const [service] = await tx.select().from(services).where(and(eq(services.id, input.serviceId), eq(services.clinicId, input.clinicId), eq(services.status, "published"))).limit(1);
      const [practitioner] = await tx.select().from(clinicPractitioners).where(and(eq(clinicPractitioners.id, input.practitionerId), eq(clinicPractitioners.clinicId, input.clinicId), eq(clinicPractitioners.active, true), eq(clinicPractitioners.credentialVerified, true))).limit(1);
      const [pb] = await tx.select().from(practitionerBranches).where(and(eq(practitionerBranches.clinicId, input.clinicId), eq(practitionerBranches.practitionerId, input.practitionerId), eq(practitionerBranches.branchId, input.branchId))).limit(1);
      const [sb] = await tx.select().from(serviceBranches).where(and(eq(serviceBranches.clinicId, input.clinicId), eq(serviceBranches.serviceId, input.serviceId), eq(serviceBranches.branchId, input.branchId))).limit(1);
      const [sp] = await tx.select().from(servicePractitioners).where(and(eq(servicePractitioners.clinicId, input.clinicId), eq(servicePractitioners.serviceId, input.serviceId), eq(servicePractitioners.practitionerId, input.practitionerId))).limit(1);
      if (!branch || !service || !practitioner || !pb || !sb || !sp) throw new BookingError("این خدمت اکنون قابل رزرو نیست.");
      const overlaps = await tx.select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt, buffer: services.bufferMinutes }).from(appointments).innerJoin(services, and(eq(services.id, appointments.serviceId), eq(services.clinicId, appointments.clinicId))).where(and(eq(appointments.clinicId, input.clinicId), eq(appointments.practitionerId, input.practitionerId), lt(appointments.startsAt, new Date(candidate.end.getTime() + service.bufferMinutes * 60_000)), inArray(appointments.status, ["pending_confirmation", "confirmed", "arrived"])));
      if (overlaps.some((row) => row.startsAt.getTime() < candidate.end.getTime() + service.bufferMinutes * 60_000 && row.endsAt.getTime() + row.buffer * 60_000 > candidate.start.getTime())) throw new BookingError("این زمان دیگر در دسترس نیست.");
      const status = service.confirmationMode === "immediate" ? "confirmed" : "pending_confirmation";
      const [created] = await tx.insert(appointments).values({ clinicId: input.clinicId, branchId: input.branchId, practitionerId: input.practitionerId, serviceId: input.serviceId, patientId: patient.id, patientLookupHash: patient.phoneLookupHash, tehranDate: localDate, startsAt: candidate.start, endsAt: candidate.end, timeZone: branch.clinic_branches.timeZone, status, idempotencyHash: idem, bookingPolicySnapshot: service.bookingPolicy, cancellationPolicySnapshot: service.cancellationPolicy, patientCancellationHours: service.patientCancellationHours, insurance: input.insurance ? parsePatientInsurance(input.insurance) : null, consentVersion: options.consentVersion, referenceCode: referenceCode() }).returning();
      await tx.insert(appointmentStatusHistory).values({ appointmentId: created.id, fromStatus: null, toStatus: status, actorPatientId: patient.id });
      return created;
}

export async function createOnlineBooking(input: BookingInput, patient: VerifiedPatient, idempotencyKey: string, options: BookingOptions) {
  const idem = keyedHash("booking", idempotencyKey);
  const startsAt = new Date(input.start);
  try {
    return await db.transaction((tx) => createOnlineBookingInTransaction(tx, input, patient, idempotencyKey, options));
  } catch (error) {
    if (error instanceof BookingError) throw error;
    if (dbConstraint(error)) {
      const [replayed] = await db.select().from(appointments).where(eq(appointments.idempotencyHash, idem)).limit(1);
      if (replayed && bookingMatches(replayed, input, patient, startsAt)) return replayed;
      throw new BookingError("برای هر شماره همراه فقط یک رزرو آنلاین در روز تهران مجاز است یا این زمان در دسترس نیست.");
    }
    throw error;
  }
}

export async function acceptAppointmentProposal(requestId: string, patient: VerifiedPatient, expectedFingerprint: string) {
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !/^[a-f0-9]{64}$/.test(expectedFingerprint)) throw new BookingError("زمان پیشنهادی تغییر کرده است.");
  try {
    return await db.transaction(async (tx) => {
      const [proposal] = await tx.select().from(appointmentRequests).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.patientId, patient.id))).limit(1).for("update");
      const fingerprint = proposal && appointmentProposalFingerprint(proposal);
      if (!proposal || !fingerprint || fingerprint !== expectedFingerprint || !proposal.serviceId || !proposal.proposedPractitionerId || !proposal.proposedStartsAt) throw new BookingError("زمان پیشنهادی تغییر کرده یا دیگر قابل پذیرش نیست.");
      const appointment = await createOnlineBookingInTransaction(tx, { clinicId: proposal.clinicId, branchId: proposal.branchId, practitionerId: proposal.proposedPractitionerId, serviceId: proposal.serviceId, start: proposal.proposedStartsAt.toISOString(), insurance: proposal.insurance ?? undefined }, patient, `request-${proposal.id}`, { consentVersion: proposal.consentVersion });
      const [converted] = await tx.update(appointmentRequests).set({ status: "converted" }).where(and(eq(appointmentRequests.id, proposal.id), eq(appointmentRequests.patientId, patient.id), eq(appointmentRequests.status, "slot_proposed"), eq(appointmentRequests.serviceId, proposal.serviceId), eq(appointmentRequests.proposedPractitionerId, proposal.proposedPractitionerId), eq(appointmentRequests.proposedStartsAt, proposal.proposedStartsAt))).returning({ id: appointmentRequests.id });
      if (!converted) throw new BookingError("زمان پیشنهادی تغییر کرده یا دیگر قابل پذیرش نیست.");
      return appointment;
    });
  } catch (error) {
    if (error instanceof BookingError) throw error;
    if (dbConstraint(error)) throw new BookingError("زمان پیشنهادی دیگر در دسترس نیست.");
    throw error;
  }
}

export async function cancelPatientBooking(appointmentId: string, patient: VerifiedPatient, now = new Date()) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(appointments).where(and(eq(appointments.id, appointmentId), eq(appointments.patientId, patient.id), eq(appointments.patientLookupHash, patient.phoneLookupHash))).limit(1).for("update");
      if (!row || !["confirmed", "pending_confirmation"].includes(row.status)) throw new BookingError("نوبت برای این نشست پیدا نشد یا قابل لغو نیست.");
      if (row.startsAt.getTime() - now.getTime() < row.patientCancellationHours * 60 * 60_000) throw new BookingError("مهلت لغو آنلاین گذشته است؛ برای هماهنگی با کلینیک تماس بگیرید.");
      const [updated] = await tx.update(appointments).set({ status: "cancelled_by_patient" }).where(and(eq(appointments.id, row.id), eq(appointments.patientId, patient.id), inArray(appointments.status, ["confirmed", "pending_confirmation"]))).returning();
      if (!updated) throw new BookingError("وضعیت نوبت تغییر کرده است.");
      await tx.insert(appointmentStatusHistory).values({ appointmentId: row.id, fromStatus: row.status, toStatus: "cancelled_by_patient", actorPatientId: patient.id });
      return updated;
    });
  } catch (error) { if (error instanceof BookingError) throw error; throw error; }
}

export async function createAppointmentRequest(input: { clinicId: string; branchId: string; serviceId?: string; mobile: unknown; preferredTimes: unknown; contactMethod?: unknown; privacyConsent: boolean; consentVersion: string; insurance?: PatientInsurance }) {
  const mobile = normalizeIranianMobile(input.mobile), preferred = input.preferredTimes;
  if (!mobile || input.privacyConsent !== true || !Array.isArray(preferred) || preferred.length < 1 || preferred.length > 3 || !preferred.every((x) => typeof x === "string" && x.trim().length >= 3 && x.trim().length <= 120) || !/^[0-9a-f-]{36}$/i.test(input.clinicId) || !/^[0-9a-f-]{36}$/i.test(input.branchId) || (input.serviceId && !/^[0-9a-f-]{36}$/i.test(input.serviceId)) || !/^[a-zA-Z0-9._-]{3,64}$/.test(input.consentVersion)) throw new BookingError("اطلاعات درخواست کامل نیست.");
  const lookup = patientPhoneLookupHash(mobile);
  if (!(await consumeAuthRateLimit({ scope: "patient_request_phone", identifier: lookup, maximum: 4, windowMs: 60 * 60_000 }))) throw new BookingError("درخواست‌های زیادی ثبت شده است. کمی بعد دوباره تلاش کنید.");
  const patientPromise = db.insert(patientIdentities).values({ phoneCiphertext: encryptPatientPhone(mobile), phoneLookupHash: lookup }).onConflictDoNothing().returning({ id: patientIdentities.id });
  const [[location], identityRows] = await Promise.all([
    db.select({ clinicId: clinicBranches.clinicId }).from(clinicBranches).innerJoin(clinics, eq(clinics.id, clinicBranches.clinicId)).where(and(eq(clinicBranches.clinicId, input.clinicId), eq(clinicBranches.id, input.branchId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).limit(1),
    patientPromise,
  ]);
  if (!location) throw new BookingError("کلینیک یا شعبه در دسترس نیست.");
  const [identity] = identityRows.length ? identityRows : await db.select({ id: patientIdentities.id }).from(patientIdentities).where(eq(patientIdentities.phoneLookupHash, lookup)).limit(1);
  if (!identity) throw new BookingError("ثبت درخواست انجام نشد.");
  if (input.serviceId) {
    const [service] = await db.select({ id: services.id }).from(services).where(and(eq(services.id, input.serviceId), eq(services.clinicId, input.clinicId), eq(services.status, "published"))).limit(1);
    if (!service) throw new BookingError("خدمت در دسترس نیست.");
  }
  const [result] = await db.insert(appointmentRequests).values({ clinicId: input.clinicId, branchId: input.branchId, serviceId: input.serviceId ?? null, patientId: identity.id, phoneCiphertext: encryptPatientPhone(mobile), phoneLookupHash: lookup, insurance: input.insurance ? parsePatientInsurance(input.insurance) : null, preferredTimes: preferred.map((x) => String(x).trim()), contactMethod: input.contactMethod === "sms" ? "sms" : "phone", privacyConsent: true, consentVersion: input.consentVersion }).returning({ id: appointmentRequests.id, status: appointmentRequests.status, createdAt: appointmentRequests.createdAt });
  return { ...result, confirmed: false };
}
