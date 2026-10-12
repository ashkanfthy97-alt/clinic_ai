import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  auditEvents,
  clinicApplications,
  clinics,
  clinicMemberships,
  staffInvites,
  users,
} from "@/db/schema";
import {
  createSession,
  getCurrentUser,
  sessionCookieName,
} from "@/lib/auth/session";
import { hashInviteToken } from "@/lib/auth/crypto";
import {
  canAttemptRateLimitedRequest,
  consumeAuthRateLimit,
} from "@/lib/auth/rate-limit";
import { hashPassword } from "@/lib/auth/password";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  normalizeEmail,
  readJsonObject,
} from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  const token = boundedText(body?.token, 128);
  const password = boundedText(body?.password, 128);
  const displayName = boundedText(body?.displayName, 160);
  const email = normalizeEmail(body?.email);
  if (
    !body ||
    !token ||
    !email ||
    !displayName ||
    (body.password !== undefined && (!password || password.length < 12))
  )
    return genericFailure();

  try {
    const ipAllowed = await canAttemptRateLimitedRequest(request, {
      scope: "invite_accept_ip",
      maximum: 30,
    });
    const tokenAllowed =
      ipAllowed &&
      (await consumeAuthRateLimit({
        scope: "invite_accept_token",
        identifier: token,
        maximum: 5,
        windowMs: 15 * 60 * 1000,
      }));
    if (!tokenAllowed) return genericFailure(429);

    const tokenHash = hashInviteToken(token);
    const [preflight] = await db
      .select({ email: staffInvites.email })
      .from(staffInvites)
      .where(
        and(
          eq(staffInvites.tokenHash, tokenHash),
          isNull(staffInvites.acceptedAt),
          isNull(staffInvites.revokedAt),
          gt(staffInvites.expiresAt, new Date()),
        ),
      )
      .limit(1);
    const passwordHash = password ? await hashPassword(password) : null;
    const currentUser = await getCurrentUser();
    const result = await db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(staffInvites)
        .where(eq(staffInvites.tokenHash, tokenHash))
        .for("update")
        .limit(1);
      if (
        !invite ||
        invite.email !== email ||
        invite.acceptedAt ||
        invite.revokedAt ||
        invite.expiresAt <= new Date()
      )
        throw new Error("Invalid invitation");
      const [clinic] = await tx
        .select()
        .from(clinics)
        .where(eq(clinics.id, invite.clinicId))
        .for("update")
        .limit(1);
      if (!clinic) throw new Error("Invalid invitation");
      if (invite.role === "owner") {
        if (!invite.approvedApplicationId || clinic.status !== "pending_setup")
          throw new Error("Invalid invitation");
        const [approval] = await tx
          .select({
            status: clinicApplications.status,
            email: clinicApplications.contactEmail,
            reviewedBy: clinicApplications.reviewedByUserId,
            platformRole: users.platformRole,
          })
          .from(clinicApplications)
          .innerJoin(users, eq(users.id, clinicApplications.reviewedByUserId))
          .where(eq(clinicApplications.id, invite.approvedApplicationId))
          .limit(1);
        if (
          !approval ||
          approval.status !== "approved" ||
          approval.email !== email ||
          approval.reviewedBy !== invite.invitedByUserId ||
          approval.platformRole !== "platform_admin"
        )
          throw new Error("Invalid invitation");
      } else if (clinic.status !== "active") {
        throw new Error("Invalid invitation");
      }

      const [existingUser] = await tx
        .select()
        .from(users)
        .where(eq(users.email, invite.email))
        .limit(1);
      let userId: string;
      let newAccount = false;
      if (existingUser) {
        if (existingUser.disabledAt || currentUser?.id !== existingUser.id)
          throw new Error("Invalid invitation");
        userId = existingUser.id;
      } else {
        if (!passwordHash || !preflight || preflight.email !== invite.email)
          throw new Error("Invalid invitation");
        const [created] = await tx
          .insert(users)
          .values({
            email: invite.email,
            displayName,
            passwordHash,
            platformRole: "member",
          })
          .returning({ id: users.id });
        userId = created.id;
        newAccount = true;
      }

      const [membership] = await tx
        .insert(clinicMemberships)
        .values({
          clinicId: invite.clinicId,
          userId,
          role: invite.role,
          createdByUserId: invite.invitedByUserId,
        })
        .onConflictDoNothing()
        .returning({ id: clinicMemberships.id });
      if (!membership) throw new Error("Invalid invitation");

      await tx
        .update(staffInvites)
        .set({ acceptedAt: new Date() })
        .where(eq(staffInvites.id, invite.id));
      if (invite.role === "owner") {
        await tx
          .update(clinics)
          .set({ status: "active", updatedAt: new Date() })
          .where(eq(clinics.id, invite.clinicId));
      }
      await tx.insert(auditEvents).values({
        actorUserId: userId,
        clinicId: invite.clinicId,
        action: "staff_invite.accepted",
        targetType: "staff_invite",
        targetId: invite.id,
        metadata: { role: invite.role },
      });
      return { userId, newAccount };
    });

    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (result.newAccount) {
      const session = await createSession(result.userId);
      response.cookies.set(sessionCookieName(), session.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: session.expiresAt,
      });
    }
    return response;
  } catch {
    return genericFailure(400);
  }
}
