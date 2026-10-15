import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { users, sessions, adminMfa } from "@/db/schema";
import { AuthorizationError, type PlatformAdminContext } from "@/lib/auth/authorization";

type Connection = Pick<typeof db, "select">;

// Same user -> session -> MFA order as application approval. These locks must
// precede application/clinic/media locks and live until the mutation commits.
export async function lockMediaAdmin(actor: PlatformAdminContext, tx: Connection) {
  const [user] = await tx.select().from(users).where(eq(users.id, actor.userId)).for("no key update");
  if (!user || user.disabledAt || user.platformRole !== "platform_admin") throw new AuthorizationError();
  const [session] = await tx.select().from(sessions).where(and(eq(sessions.id, actor.sessionId), eq(sessions.userId, actor.userId))).for("no key update");
  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.mfaVerifiedAt || session.mfaVerifiedAt <= new Date(Date.now() - 12 * 3600000)) throw new AuthorizationError();
  const [mfa] = await tx.select().from(adminMfa).where(eq(adminMfa.userId, actor.userId)).for("no key update");
  if (!mfa || !mfa.enabledAt || mfa.enabledAt <= new Date(0)) throw new AuthorizationError();
}

export async function lockMediaApplicant(identity: { id: string; sessionId: string }, tx: Connection) {
  const [user] = await tx.select().from(users).where(eq(users.id, identity.id)).for("no key update");
  if (!user || user.disabledAt || user.accountKind !== "doctor" || user.platformRole === "platform_admin" || !user.medicalLicenseNumber) throw new AuthorizationError();
  const [session] = await tx.select().from(sessions).where(and(eq(sessions.id, identity.sessionId), eq(sessions.userId, identity.id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).for("no key update");
  if (!session) throw new AuthorizationError();
}
