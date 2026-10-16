import "server-only";
import { and, eq, isNull, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { users, sessions, clinicApplications, auditEvents, staffVerifiedPhones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { AuthorizationError } from "@/lib/auth/authorization";
import { validateApplication, ApplicationConflictError } from "./applications";

export async function requireDoctorAccount() {
  const identity = await getCurrentUser();
  if (!identity || identity.platformRole === "platform_admin") throw new AuthorizationError();
  const [user] = await db.select().from(users).where(and(eq(users.id, identity.id), eq(users.accountKind, "doctor"), isNull(users.disabledAt))).limit(1);
  if (!user) throw new AuthorizationError();
  return { ...user, sessionId: identity.sessionId };
}
export async function getDoctorApplication() {
  const user = await requireDoctorAccount();
  const [application] = await db.select().from(clinicApplications).where(eq(clinicApplications.applicantUserId, user.id)).limit(1);
  return { user, application: application ?? null };
}
export async function saveDoctorApplication(body: Record<string, unknown>) {
  const identity = await requireDoctorAccount();
  const license = typeof body.medicalLicenseNumber === "string" ? body.medicalLicenseNumber.trim().replace(/[۰-۹]/g, c => String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)) : identity.medicalLicenseNumber;
  if (!license || !/^[0-9]{3,12}$/.test(license)) throw new Error("Medical license required");
  const values = validateApplication({ ...body, contactName: identity.displayName, contactEmail: identity.email });
  if (!["دندان‌پزشکی", "غربالگری", "فیزیوتراپی", "داخلی"].includes(values.treatmentCategory)) throw new Error("Invalid specialty");
  return db.transaction(async (tx) => {
    // All onboarding paths lock applicant before application; no-key locks coexist with audit/media FK checks.
    const [user] = await tx.select().from(users).where(eq(users.id, identity.id)).for("no key update");
    if (!user || user.disabledAt || user.accountKind !== "doctor") throw new AuthorizationError();
    const [session] = await tx.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.id, identity.sessionId), eq(sessions.userId, identity.id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).for("no key update");
    if (!session) throw new AuthorizationError();
    const [phone] = await tx.select().from(staffVerifiedPhones).where(eq(staffVerifiedPhones.userId,user.id));
    if (!phone) throw new Error("Verified mobile required");
    await tx.update(users).set({medicalLicenseNumber:license}).where(eq(users.id,user.id));
    const [existing] = await tx.select().from(clinicApplications).where(eq(clinicApplications.applicantUserId, user.id)).for("update");
    if (existing && existing.status === "approved") throw new ApplicationConflictError();
    let applicationId: string;
    if (existing) {
      applicationId = existing.id;
      await tx.update(clinicApplications).set({ ...values, status: "pending", reviewReason: null, reviewedAt: null, reviewedByUserId: null }).where(eq(clinicApplications.id, existing.id));
    } else {
      const [created] = await tx.insert(clinicApplications).values({ ...values, applicantUserId: user.id, status: "pending" }).returning({ id: clinicApplications.id });
      applicationId = created.id;
    }
    await tx.insert(auditEvents).values({ actorUserId: user.id, action: existing ? "clinic_application.doctor_updated" : "clinic_application.doctor_submitted", targetType: "clinic_application", targetId: applicationId });
    return { status: "pending", applicationId };
  });
}
