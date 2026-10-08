import "server-only";

import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, clinicInvitations, clinicMemberships, clinics, users } from "@/db/schema";
import { canAcceptClinicInvitation, createClinicInvitationToken, hashClinicInvitationToken, normalizeInvitationEmail } from "@/lib/clinic-invitation-rules";
import { clinicInvitationUrl, deliverClinicInvitationEmail, type InvitationDelivery } from "@/lib/clinic-invitation-email";

type InvitationRole = "doctor" | "receptionist";
type Result<T> = ({ ok: true } & T) | { ok: false; code: string };
type ServiceOptions = {
  db: typeof db;
  now?: () => Date;
  appBaseUrl?: string;
  isProduction?: boolean;
  sendEmail?: (email: string, role: InvitationRole, url: string) => Promise<InvitationDelivery | boolean>;
};

export function createClinicInvitationService(options: ServiceOptions = { db }) {
  const database = options.db;
  const now = options.now ?? (() => new Date());
  const isProduction = options.isProduction ?? process.env.NODE_ENV === "production";
  const sendEmail = options.sendEmail ?? deliverClinicInvitationEmail;
  const appBaseUrl = options.appBaseUrl ?? process.env.APP_BASE_URL ?? (isProduction ? undefined : "http://localhost:3000");

  async function revokeAfterDeliveryFailure(invitationId: number, actorId: number, clinicId: number): Promise<void> {
    await database.transaction(async (tx) => {
      const at = now();
      await tx.update(clinicInvitations).set({ revokedAt: at }).where(and(
        eq(clinicInvitations.id, invitationId), eq(clinicInvitations.clinicId, clinicId),
        isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt),
      ));
      await tx.insert(auditLog).values({ clinicId, actorId, action: "clinic.invitation.delivery_failed", entity: "clinic_invitations", entityId: String(invitationId), diff: JSON.stringify({ delivery: "not_accepted" }) });
    });
  }

  return {
    async create(input: { clinicId: number; inviterUserId: number; email: unknown; role: unknown }): Promise<Result<{ invitationId: number; url?: string; delivery: "accepted" | "development_link" }>> {
      const email = normalizeInvitationEmail(input.email);
      const role = input.role === "doctor" || input.role === "receptionist" ? input.role : null;
      if (!Number.isSafeInteger(input.clinicId) || input.clinicId < 1 || !Number.isSafeInteger(input.inviterUserId) || input.inviterUserId < 1 || !email || !role) return { ok: false, code: "invalid_input" };

      const pair = createClinicInvitationToken();
      const created = await database.transaction(async (tx) => {
        const [authorized] = await tx.select({ id: clinicMemberships.id })
          .from(clinicMemberships).innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId)).innerJoin(users, eq(users.id, clinicMemberships.userId))
          .where(and(eq(clinicMemberships.clinicId, input.clinicId), eq(clinicMemberships.userId, input.inviterUserId), eq(clinicMemberships.role, "owner"), eq(clinicMemberships.status, "active"), eq(clinics.status, "active"), eq(users.isActive, true))).limit(1);
        if (!authorized) return { ok: false as const, code: "forbidden" };

        const existingMembership = await tx.select({ id: clinicMemberships.id }).from(clinicMemberships)
          .innerJoin(users, eq(users.id, clinicMemberships.userId))
          .where(and(eq(clinicMemberships.clinicId, input.clinicId), eq(users.email, email))).limit(1);
        if (existingMembership.length) return { ok: false as const, code: "already_member" };

        const at = now();
        await tx.update(clinicInvitations).set({ revokedAt: at }).where(and(
          eq(clinicInvitations.clinicId, input.clinicId), eq(clinicInvitations.emailNormalized, email),
          isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt),
        ));
        const expiresAt = new Date(at.getTime() + 7 * 24 * 60 * 60 * 1000);
        const [invitation] = await tx.insert(clinicInvitations).values({
          clinicId: input.clinicId, emailNormalized: email, role, tokenHash: pair.tokenHash,
          invitedByUserId: input.inviterUserId, expiresAt,
        }).returning({ id: clinicInvitations.id });
        if (!invitation) return { ok: false as const, code: "unavailable" };
        await tx.insert(auditLog).values({ clinicId: input.clinicId, actorId: input.inviterUserId, action: "clinic.invitation.created", entity: "clinic_invitations", entityId: String(invitation.id), diff: JSON.stringify({ role, expiresAt: expiresAt.toISOString() }) });
        return { ok: true as const, invitationId: invitation.id };
      });
      if (!created.ok) return created;

      const url = clinicInvitationUrl(pair.token, appBaseUrl, isProduction);
      if (!url) {
        await revokeAfterDeliveryFailure(created.invitationId, input.inviterUserId, input.clinicId);
        return { ok: false, code: "delivery_unavailable" };
      }
      const delivery = await sendEmail(email, role, url);
      const state = delivery === true || delivery === "accepted" ? "accepted" : delivery === "not_configured" ? "not_configured" : "failed";
      if (state === "accepted") return { ok: true, invitationId: created.invitationId, delivery: "accepted" };
      if (state === "not_configured" && !isProduction) return { ok: true, invitationId: created.invitationId, url, delivery: "development_link" };
      await revokeAfterDeliveryFailure(created.invitationId, input.inviterUserId, input.clinicId);
      return { ok: false, code: "delivery_unavailable" };
    },

    async preview(token: unknown): Promise<Result<{ clinicName: string; role: InvitationRole }>> {
      const tokenHash = hashClinicInvitationToken(token);
      if (!tokenHash) return { ok: false, code: "invalid_invitation" };
      const [row] = await database.select({ invitation: clinicInvitations, clinicName: clinics.name, clinicStatus: clinics.status })
        .from(clinicInvitations).innerJoin(clinics, eq(clinics.id, clinicInvitations.clinicId))
        .where(eq(clinicInvitations.tokenHash, tokenHash)).limit(1);
      if (!row || !canAcceptClinicInvitation(row.invitation, row.clinicStatus, row.invitation.emailNormalized, now())) return { ok: false, code: "invalid_invitation" };
      return { ok: true, clinicName: row.clinicName, role: row.invitation.role };
    },

    async list(clinicId: number) {
      return database.select({ id: clinicInvitations.id, email: clinicInvitations.emailNormalized, role: clinicInvitations.role, expiresAt: clinicInvitations.expiresAt, createdAt: clinicInvitations.createdAt })
        .from(clinicInvitations).where(and(eq(clinicInvitations.clinicId, clinicId), isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt), gt(clinicInvitations.expiresAt, now())))
        .orderBy(desc(clinicInvitations.createdAt));
    },

    async revoke(input: { clinicId: number; invitationId: number; actorId: number }): Promise<Result<Record<never, never>>> {
      if (![input.clinicId, input.invitationId, input.actorId].every((id) => Number.isSafeInteger(id) && id > 0)) return { ok: false, code: "invalid_input" };
      return database.transaction(async (tx) => {
        const [owner] = await tx.select({ id: clinicMemberships.id }).from(clinicMemberships).innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
          .where(and(eq(clinicMemberships.clinicId, input.clinicId), eq(clinicMemberships.userId, input.actorId), eq(clinicMemberships.role, "owner"), eq(clinicMemberships.status, "active"), eq(clinics.status, "active"))).limit(1);
        if (!owner) return { ok: false as const, code: "forbidden" };
        const at = now();
        const [revoked] = await tx.update(clinicInvitations).set({ revokedAt: at }).where(and(
          eq(clinicInvitations.id, input.invitationId), eq(clinicInvitations.clinicId, input.clinicId),
          isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt), gt(clinicInvitations.expiresAt, at),
        )).returning({ id: clinicInvitations.id });
        if (!revoked) return { ok: false as const, code: "invalid_invitation" };
        await tx.insert(auditLog).values({ clinicId: input.clinicId, actorId: input.actorId, action: "clinic.invitation.revoked", entity: "clinic_invitations", entityId: String(input.invitationId), diff: JSON.stringify({ revoked: true }) });
        return { ok: true as const };
      });
    },

    async accept(input: { token: unknown; existingUserId?: number; fullName?: unknown; passwordHash?: string }): Promise<Result<{ userId: number; clinicId: number; role: InvitationRole; clinicName: string }>> {
      const tokenHash = hashClinicInvitationToken(input.token);
      if (!tokenHash) return { ok: false, code: "invalid_invitation" };
      try {
        return await database.transaction(async (tx) => {
          const [row] = await tx.select({ invitation: clinicInvitations, clinicName: clinics.name, clinicStatus: clinics.status })
            .from(clinicInvitations).innerJoin(clinics, eq(clinics.id, clinicInvitations.clinicId))
            .where(eq(clinicInvitations.tokenHash, tokenHash)).for("update").limit(1);
        if (!row || row.clinicStatus !== "active" || row.invitation.acceptedAt !== null || row.invitation.revokedAt !== null || !(row.invitation.expiresAt instanceof Date) || row.invitation.expiresAt <= now()) return { ok: false as const, code: "invalid_invitation" };

          let user: typeof users.$inferSelect | undefined;
          if (input.existingUserId !== undefined) {
            [user] = await tx.select().from(users).where(eq(users.id, input.existingUserId)).for("update").limit(1);
            if (!user || !user.isActive || normalizeInvitationEmail(user.email) !== row.invitation.emailNormalized) return { ok: false as const, code: "recipient_mismatch" };
            if (user.role !== row.invitation.role) return { ok: false as const, code: "role_mismatch" };
          } else {
            const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, row.invitation.emailNormalized)).limit(1);
            if (existing.length) return { ok: false as const, code: "login_required" };
            const fullName = typeof input.fullName === "string" ? input.fullName.trim().replace(/\s+/g, " ") : "";
            if (!input.passwordHash || !fullName || fullName.length > 120) return { ok: false as const, code: "invalid_input" };
            [user] = await tx.insert(users).values({ email: row.invitation.emailNormalized, fullName, passwordHash: input.passwordHash, role: row.invitation.role, isActive: true }).returning();
            if (!user) return { ok: false as const, code: "unavailable" };
          }

          if (!canAcceptClinicInvitation(row.invitation, row.clinicStatus, user.email, now())) return { ok: false as const, code: "recipient_mismatch" };

          const existingMembership = await tx.select({ id: clinicMemberships.id }).from(clinicMemberships)
            .where(and(eq(clinicMemberships.clinicId, row.invitation.clinicId), eq(clinicMemberships.userId, user.id))).limit(1);
          if (existingMembership.length) return { ok: false as const, code: "already_member" };
          const at = now();
          const [consumed] = await tx.update(clinicInvitations).set({ acceptedAt: at, acceptedByUserId: user.id }).where(and(
            eq(clinicInvitations.id, row.invitation.id), isNull(clinicInvitations.acceptedAt), isNull(clinicInvitations.revokedAt), gt(clinicInvitations.expiresAt, at),
          )).returning({ id: clinicInvitations.id });
          if (!consumed) return { ok: false as const, code: "invalid_invitation" };
          await tx.insert(clinicMemberships).values({ clinicId: row.invitation.clinicId, userId: user.id, role: row.invitation.role, status: "active" });
          await tx.insert(auditLog).values({ clinicId: row.invitation.clinicId, actorId: user.id, action: "clinic.invitation.accepted", entity: "clinic_invitations", entityId: String(row.invitation.id), diff: JSON.stringify({ role: row.invitation.role }) });
          return { ok: true as const, userId: user.id, clinicId: row.invitation.clinicId, role: row.invitation.role, clinicName: row.clinicName };
        });
      } catch (error) {
        if (typeof error === "object" && error && "code" in error && error.code === "23505") return { ok: false, code: "already_member" };
        return { ok: false, code: "unavailable" };
      }
    },
  };
}

export const clinicInvitationService = createClinicInvitationService({ db });
