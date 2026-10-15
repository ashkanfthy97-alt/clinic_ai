import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { auditEvents, staffInvites } from "@/db/schema";
import {
  assertClinicScope,
  requireClinicMembership,
} from "@/lib/auth/authorization";
import { newOpaqueToken, hashInviteToken } from "@/lib/auth/crypto";
import {
  canAttemptRateLimitedRequest,
  consumeAuthRateLimit,
} from "@/lib/auth/rate-limit";
import {
  genericFailure,
  isSameOriginMutation,
  normalizeEmail,
  readJsonObject,
} from "@/lib/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  const email = normalizeEmail(body?.email);
  const role = body?.role;
  if (
    !body ||
    !email ||
    (role !== "manager" && role !== "doctor" && role !== "receptionist")
  ) {
    return genericFailure();
  }
  try {
    const { clinicId } = await context.params;
    const scope = await requireClinicMembership(clinicId, ["owner", "doctor"]);
    if (scope.role === "doctor" && role !== "receptionist") return genericFailure(403);
    const ipAllowed = await canAttemptRateLimitedRequest(request, {
      scope: "staff_invite_ip",
      maximum: 30,
    });
    const allowed =
      ipAllowed &&
      (await consumeAuthRateLimit({
        scope: "staff_invite_clinic_email",
        identifier: `${scope.clinicId}:${email}`,
        maximum: 5,
        windowMs: 15 * 60 * 1000,
      }));
    if (!allowed) return genericFailure(429);

    const token = newOpaqueToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.transaction(async (tx) => {
      await assertClinicScope(scope, ["owner", "doctor"], tx, true);
      const [invite] = await tx
        .insert(staffInvites)
        .values({
          clinicId: scope.clinicId,
          email,
          role,
          tokenHash: hashInviteToken(token),
          invitedByUserId: scope.userId,
          expiresAt,
        })
        .returning({ id: staffInvites.id });
      await tx.insert(auditEvents).values({
        actorUserId: scope.userId,
        clinicId: scope.clinicId,
        action: "staff_invite.created",
        targetType: "staff_invite",
        targetId: invite.id,
        metadata: { role },
      });
    });
    // Email delivery is intentionally not configured. The owner sees the one-time token once.
    return NextResponse.json(
      { invitationToken: token, expiresAt },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure(403);
  }
}
