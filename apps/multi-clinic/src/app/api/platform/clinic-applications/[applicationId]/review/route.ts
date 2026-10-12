import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { auditEvents, clinicApplications, clinics, staffInvites } from "@/db/schema";
import { AuthorizationError, requirePlatformAdmin } from "@/lib/auth/authorization";
import { hashInviteToken, newOpaqueToken } from "@/lib/auth/crypto";
import { boundedText, genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";

export const runtime = "nodejs";

class ReviewConflictError extends Error {}

function hasPostgresCode(error: unknown, expectedCode: string): boolean {
  const seen = new Set<object>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if ("code" in current && current.code === expectedCode) return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

export async function POST(request: Request, context: { params: Promise<{ applicationId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const admin = await requirePlatformAdmin();
    const { applicationId } = await context.params;
    if (!isUuid(applicationId)) return genericFailure();
    const body = await readJsonObject(request, 2048);
    if (!body || (body.decision !== "approve" && body.decision !== "reject")) return genericFailure();
    const slug = body.decision === "approve" ? boundedText(body.slug, 80) : null;
    if (body.decision === "approve" && (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))) return genericFailure();
    const decision = body.decision;
    const token = decision === "approve" ? newOpaqueToken() : null;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.transaction(async (tx) => {
      const [application] = await tx.select().from(clinicApplications)
        .where(eq(clinicApplications.id, applicationId)).for("update").limit(1);
      if (!application || application.status !== "pending") throw new ReviewConflictError();
      let clinicId: string | null = null;
      if (decision === "approve" && slug && token) {
        const [clinic] = await tx.insert(clinics).values({ slug, name: application.clinicName,
          treatmentCategory: application.treatmentCategory, description: application.description,
          publicAddress: application.publicAddress, status: "pending_setup",
        }).returning({ id: clinics.id });
        clinicId = clinic.id;
        await tx.insert(staffInvites).values({ clinicId, email: application.contactEmail, role: "owner",
          approvedApplicationId: application.id, invitedByUserId: admin.userId,
          tokenHash: hashInviteToken(token), expiresAt });
      }
      await tx.update(clinicApplications).set({ status: decision === "approve" ? "approved" : "rejected",
        reviewedAt: new Date(), reviewedByUserId: admin.userId }).where(eq(clinicApplications.id, application.id));
      await tx.insert(auditEvents).values({ actorUserId: admin.userId, clinicId,
        action: decision === "approve" ? "clinic_application.approved" : "clinic_application.rejected",
        targetType: "clinic_application", targetId: application.id, metadata: { decision } });
    });
    return Response.json(token ? { ok: true, invitationToken: token, expiresAt } : { ok: true },
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return genericFailure(403);
    if (error instanceof ReviewConflictError || hasPostgresCode(error, "23505")) return genericFailure(409);
    return genericFailure(503);
  }
}
