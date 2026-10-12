import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  auditEvents,
  clinicApplications,
  clinics,
  staffInvites,
} from "@/db/schema";
import {
  assertPlatformAdmin,
  requirePlatformAdmin,
  type PlatformAdminContext,
} from "@/lib/auth/authorization";

export async function listPendingApplications() {
  await requirePlatformAdmin();
  return db
    .select({
      id: clinicApplications.id,
      clinicName: clinicApplications.clinicName,
      legalName: clinicApplications.legalName,
      contactName: clinicApplications.contactName,
      contactEmail: clinicApplications.contactEmail,
      contactPhone: clinicApplications.contactPhone,
      treatmentCategory: clinicApplications.treatmentCategory,
      requestedSlug: clinicApplications.requestedSlug,
      publicAddress: clinicApplications.publicAddress,
      description: clinicApplications.description,
      createdAt: clinicApplications.createdAt,
    })
    .from(clinicApplications)
    .where(eq(clinicApplications.status, "pending"))
    .orderBy(asc(clinicApplications.createdAt))
    .limit(100);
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
  await db.transaction(async (tx) => {
    const [app] = await tx
      .select()
      .from(clinicApplications)
      .where(eq(clinicApplications.id, applicationId))
      .for("update");
    if (!app || app.status !== "pending") throw new ApplicationConflictError();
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
          publicAddress: app.publicAddress,
          status: "pending_setup",
          profileStatus: "draft",
        })
        .returning({ id: clinics.id });
      clinicId = clinic.id;
      await tx.insert(staffInvites).values({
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
  return token ? { ok: true, invitationToken: token, expiresAt } : { ok: true };
}
