import { parseInsuranceContracts } from "@/lib/insurance";
import "server-only";
import { asc, eq, and, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import {
  auditEvents,
  applicationMedia,
  clinicMedia,
  clinicApplications,
  clinics,
  clinicMemberships,
  clinicPractitioners,
  users,
  sessions,
  adminMfa,
  staffInvites,
} from "@/db/schema";
import {
  assertPlatformAdmin,
  requirePlatformAdmin,
  AuthorizationError,
  type PlatformAdminContext,
} from "@/lib/auth/authorization";

export async function listPendingApplications() {
  await requirePlatformAdmin();
  const applications = await db
    .select({
      id: clinicApplications.id,
      applicantUserId: clinicApplications.applicantUserId,
      medicalLicenseNumber: users.medicalLicenseNumber,
      clinicName: clinicApplications.clinicName,
      legalName: clinicApplications.legalName,
      contactName: clinicApplications.contactName,
      contactEmail: clinicApplications.contactEmail,
      contactPhone: clinicApplications.contactPhone,
      treatmentCategory: clinicApplications.treatmentCategory,
      requestedSlug: clinicApplications.requestedSlug,
      publicAddress: clinicApplications.publicAddress,
      description: clinicApplications.description,
      insuranceContracts: clinicApplications.insuranceContracts,
      createdAt: clinicApplications.createdAt,
    })
    .from(clinicApplications)
    .leftJoin(users, eq(users.id, clinicApplications.applicantUserId))
    .where(eq(clinicApplications.status, "pending"))
    .orderBy(asc(clinicApplications.createdAt))
    .limit(100);
  return Promise.all(applications.map(async (application) => ({ ...application, images: await db.select({ id: applicationMedia.id, alt: applicationMedia.alt }).from(applicationMedia).where(eq(applicationMedia.applicationId, application.id)) })));
}

import { hashInviteToken, newOpaqueToken } from "@/lib/auth/crypto";
import { boundedText, normalizeEmail } from "@/lib/http";
export const CONSENT_VERSION = "2026-10-12";
export class ApplicationConflictError extends Error {}
export function validateApplication(body: Record<string, unknown>) {
  const clinicName = boundedText(body.clinicName, 160),
    legalName = boundedText(body.legalName, 200),
    treatmentCategory = boundedText(body.treatmentCategory, 100),
    contactName = boundedText(body.contactName, 160),
    contactEmail = normalizeEmail(body.contactEmail),
    contactPhone = boundedText(body.contactPhone, 40);
  if (
    !clinicName ||
    !legalName ||
    !treatmentCategory ||
    !contactName ||
    !contactEmail ||
    !contactPhone ||
    body.consentVersion !== CONSENT_VERSION ||
    body.consentAccepted !== "yes"
  )
    throw new Error("Invalid application");
  const requestedSlug =
    body.requestedSlug === undefined
      ? null
      : boundedText(body.requestedSlug, 80);
  if (
    body.requestedSlug !== undefined &&
    (!requestedSlug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(requestedSlug))
  )
    throw new Error("Invalid application");
  const publicAddress =
    body.publicAddress === undefined
      ? null
      : boundedText(body.publicAddress, 300);
  const description =
    body.description === undefined ? null : boundedText(body.description, 1500);
  if (
    (body.publicAddress !== undefined && !publicAddress) ||
    (body.description !== undefined && !description)
  )
    throw new Error("Invalid application");
  return {
    clinicName,
    legalName,
    treatmentCategory,
    contactName,
    contactEmail,
    contactPhone,
    requestedSlug,
    publicAddress,
    description,
    insuranceContracts: parseInsuranceContracts(body.insuranceContracts),
    consentVersion: CONSENT_VERSION,
  };
}
export async function submitClinicApplication(body: Record<string, unknown>) {
  const values = validateApplication(body),
    editToken = newOpaqueToken();
  const applicationId = await db.transaction(async (tx) => {
    const [app] = await tx
      .insert(clinicApplications)
      .values({
        ...values,
        status: "pending",
        editTokenHash: hashInviteToken(editToken),
      })
      .returning({ id: clinicApplications.id });
    await tx.insert(auditEvents).values({
      action: "clinic_application.submitted",
      targetType: "clinic_application",
      targetId: app.id,
      metadata: { status: "pending" },
    });
    return app.id;
  });
  return { status: "pending", applicationId, editToken };
}
export async function resubmitClinicApplication(
  token: string,
  body: Record<string, unknown>,
) {
  const values = validateApplication(body);
  return db.transaction(async (tx) => {
    const [app] = await tx
      .select()
      .from(clinicApplications)
      .where(eq(clinicApplications.editTokenHash, hashInviteToken(token)))
      .for("update");
    if (
      !app ||
      !["rejected", "request_changes"].includes(app.status) ||
      app.contactEmail !== values.contactEmail
    )
      throw new ApplicationConflictError();
    await tx
      .update(clinicApplications)
      .set({
        ...values,
        status: "pending",
        reviewedAt: null,
        reviewedByUserId: null,
        reviewReason: null,
      })
      .where(eq(clinicApplications.id, app.id));
    await tx.insert(auditEvents).values({
      action: "clinic_application.resubmitted",
      targetType: "clinic_application",
      targetId: app.id,
    });
    return { status: "pending" };
  });
}
export async function getApplicationForEdit(token: string) {
  const [app] = await db
    .select({
      status: clinicApplications.status,
      reviewReason: clinicApplications.reviewReason,
    })
    .from(clinicApplications)
    .where(eq(clinicApplications.editTokenHash, hashInviteToken(token)))
    .limit(1);
  if (!app) throw new ApplicationConflictError();
  return app;
}
export async function reviewClinicApplication(
  actor: PlatformAdminContext,
  applicationId: string,
  decision: {
    decision: "approve" | "reject" | "request_changes";
    slug?: string;
    reason?: string;
  },
) {
  await assertPlatformAdmin(actor);
  const choice = decision.decision;
  if (!["approve", "reject", "request_changes"].includes(choice))
    throw new Error("Invalid decision");
  const reason =
    choice !== "approve" ? boundedText(decision.reason, 1000) : null;
  if (choice !== "approve" && !reason)
    throw new Error("Review reason required");
  if (
    choice === "approve" &&
    (!decision.slug ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(decision.slug) ||
      decision.slug.length > 80)
  )
    throw new Error("Invalid slug");
  const token = choice === "approve" ? newOpaqueToken() : null,
    expiresAt = new Date(Date.now() + 7 * 86400000);
  let linkedDoctor = false;
  await db.transaction(async (tx) => {
    // Revalidate and retain admin authority for the full approval transaction.
    const [administrator] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, actor.userId), eq(users.platformRole, "platform_admin"), isNull(users.disabledAt))).for("no key update");
    if (!administrator) throw new AuthorizationError();
    const [adminSession] = await tx.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.id, actor.sessionId), eq(sessions.userId, actor.userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()), gt(sessions.mfaVerifiedAt, new Date(Date.now() - 12 * 3600000)))).for("no key update");
    if (!adminSession) throw new AuthorizationError();
    const [mfa] = await tx.select({ id: adminMfa.userId }).from(adminMfa).where(and(eq(adminMfa.userId, actor.userId), gt(adminMfa.enabledAt, new Date(0)))).for("no key update");
    if (!mfa) throw new AuthorizationError();
    const [identity] = await tx.select({ applicantUserId: clinicApplications.applicantUserId }).from(clinicApplications).where(eq(clinicApplications.id, applicationId)).limit(1);
    if (!identity) throw new ApplicationConflictError();
    const [doctor] = identity.applicantUserId ? await tx.select().from(users).where(eq(users.id, identity.applicantUserId)).for("no key update") : [];
    const [app] = await tx
      .select()
      .from(clinicApplications)
      .where(eq(clinicApplications.id, applicationId))
      .for("update");
    if (!app || app.status !== "pending" || app.applicantUserId !== identity.applicantUserId) throw new ApplicationConflictError();
    linkedDoctor = Boolean(app.applicantUserId);
    let clinicId: string | null = null;
    if (choice === "approve" && token) {
      const [clinic] = await tx
        .insert(clinics)
        .values({
          slug: decision.slug!,
          name: app.clinicName,
          legalName: app.legalName,
          treatmentCategory: app.treatmentCategory,
          description: app.description,
          insuranceContracts: app.insuranceContracts,
          publicAddress: app.publicAddress,
          status: app.applicantUserId ? "active" : "pending_setup",
          profileStatus: "draft",
        })
        .returning({ id: clinics.id });
      clinicId = clinic.id;
      if (app.applicantUserId) {
        if (!doctor || doctor.disabledAt || doctor.accountKind !== "doctor" || !doctor.medicalLicenseNumber) throw new ApplicationConflictError();
        const images = await tx.select().from(applicationMedia).where(eq(applicationMedia.applicationId, app.id));
        for (const image of images) await tx.insert(clinicMedia).values({ clinicId, uploadedBy: image.uploadedBy, storageKey: image.storageKey, alt: image.alt, decorative: false, contentType: image.contentType, byteSize: image.byteSize, width: image.width, height: image.height, checksum: image.checksum, status: "pending_review" });
        await tx.delete(applicationMedia).where(eq(applicationMedia.applicationId, app.id));
        await tx.insert(clinicMemberships).values({ clinicId, userId: doctor.id, role: "doctor", active: true, createdByUserId: actor.userId });
        await tx.insert(clinicPractitioners).values({ clinicId, userId: doctor.id, displayName: doctor.displayName, specialty: app.treatmentCategory, credentialVerified: false });
      } else await tx.insert(staffInvites).values({
        clinicId,
        email: app.contactEmail,
        role: "owner",
        approvedApplicationId: app.id,
        invitedByUserId: actor.userId,
        tokenHash: hashInviteToken(token),
        expiresAt,
      });
    }
    await tx
      .update(clinicApplications)
      .set({
        status:
          choice === "approve"
            ? "approved"
            : choice === "reject"
              ? "rejected"
              : "request_changes",
        approvedClinicId: clinicId,
        reviewedAt: new Date(),
        reviewedByUserId: actor.userId,
        reviewReason: reason,
        editTokenHash: app.editTokenHash,
      })
      .where(eq(clinicApplications.id, app.id));
    await tx.insert(auditEvents).values({
      actorUserId: actor.userId,
      clinicId,
      action: `clinic_application.${choice}`,
      targetType: "clinic_application",
      targetId: app.id,
      metadata: { decision: choice },
    });
  });
  return token && !linkedDoctor ? { ok: true, invitationToken: token, expiresAt } : { ok: true };
}
