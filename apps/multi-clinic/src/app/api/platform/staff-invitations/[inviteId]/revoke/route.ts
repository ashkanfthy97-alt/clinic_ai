import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { auditEvents, staffInvites } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { genericFailure, isSameOriginMutation, isUuid } from "@/lib/http";
export async function POST(
  request: Request,
  context: { params: Promise<{ inviteId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const actor = await requirePlatformAdmin(),
      { inviteId } = await context.params;
    if (!isUuid(inviteId)) return genericFailure();
    await db.transaction(async (tx) => {
      const [invite] = await tx
        .update(staffInvites)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(staffInvites.id, inviteId),
            isNull(staffInvites.acceptedAt),
            isNull(staffInvites.revokedAt),
          ),
        )
        .returning();
      if (!invite) throw new Error("Unavailable");
      await tx
        .insert(auditEvents)
        .values({
          actorUserId: actor.userId,
          clinicId: invite.clinicId,
          action: "staff_invite.revoked",
          targetType: "staff_invite",
          targetId: invite.id,
        });
    });
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
