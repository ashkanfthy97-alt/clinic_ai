import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicPatientProfiles, clinicPractitioners, dentalTreatments, auditEvents } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import { decryptClinicalValue } from "@/lib/clinical/records";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { getSurfaceOrigin } from "@/lib/host-policy";
import type { PatientProfile } from "./patients";
type Delivery = { configured: boolean; send(mobile: string, url: string): Promise<void> };
// A link never authenticates a patient. The destination still requires their OTP session.
const localOutbox = new Map<string, string>();
const provider: Delivery = {
  get configured() { return process.env.NODE_ENV !== "production" && process.env.PATIENT_PORTAL_DELIVERY_PROVIDER === "mock"; },
  async send(mobile, url) { if (!this.configured) throw new Error("Portal delivery unavailable"); localOutbox.set(mobile, url); },
};
export async function notifyPatientPortal(scope: AuthorizedClinicScope, patientId: string, treatmentId?: string) {
  await assertClinicScope(scope, treatmentId ? ["doctor"] : ["doctor", "receptionist"]);
  const [profile] = await db.select({ content: clinicPatientProfiles.profileCiphertext }).from(clinicPatientProfiles).where(and(eq(clinicPatientProfiles.clinicId, scope.clinicId), eq(clinicPatientProfiles.patientId, patientId), isNull(clinicPatientProfiles.deletedAt))).limit(1);
  if (!profile) throw new AuthorizationError();
  if (treatmentId) {
    const [treatment] = await db.select({ id: dentalTreatments.id }).from(dentalTreatments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, dentalTreatments.practitionerId), eq(clinicPractitioners.clinicId, dentalTreatments.clinicId))).where(and(eq(dentalTreatments.id, treatmentId), eq(dentalTreatments.clinicId, scope.clinicId), eq(dentalTreatments.patientId, patientId), eq(clinicPractitioners.userId, scope.userId), eq(clinicPractitioners.active, true))).limit(1);
    if (!treatment) throw new AuthorizationError();
  }
  if (!await consumeAuthRateLimit({ scope: "portal_delivery", identifier: `${scope.clinicId}:${patientId}`, maximum: 5, windowMs: 3600000 })) throw new Error("Portal delivery rate limited");
  let deliveryStatus: "sent" | "failed" | "unconfigured" = "unconfigured";
  if (provider.configured) {
    try { const data = JSON.parse(decryptClinicalValue(profile.content)) as PatientProfile; await provider.send(data.phone, `${getSurfaceOrigin("clinic")}/patient/clinics/${scope.clinicId}`); deliveryStatus = "sent"; } catch { deliveryStatus = "failed"; }
  }
  await db.transaction(async (tx) => {
    await assertClinicScope(scope, treatmentId ? ["doctor"] : ["doctor", "receptionist"], tx, true);
    if (treatmentId) { const [row] = await tx.select({ attempts: dentalTreatments.deliveryAttempts }).from(dentalTreatments).where(and(eq(dentalTreatments.id, treatmentId), eq(dentalTreatments.clinicId, scope.clinicId), eq(dentalTreatments.patientId, patientId))).for("update").limit(1); if (!row) throw new AuthorizationError(); await tx.update(dentalTreatments).set({ deliveryStatus, deliveryAttempts: row.attempts + 1 }).where(eq(dentalTreatments.id, treatmentId)); }
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "patient.portal.delivery", targetType: treatmentId ? "dental_treatment" : "patient_portal", targetId: treatmentId ?? patientId, metadata: { deliveryStatus } });
  });
  return { deliveryStatus, message: deliveryStatus === "sent" ? "لینک فضای بیمار ارسال شد؛ ورود همچنان به تأیید شماره نیاز دارد." : deliveryStatus === "failed" ? "ارسال انجام نشد؛ می‌توانید دوباره تلاش کنید." : "سرویس ارسال لینک هنوز تنظیم نشده است؛ ثبت پرونده و درمان محفوظ است." };
}
