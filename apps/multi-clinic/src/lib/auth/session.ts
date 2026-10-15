import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { clinicMemberships, clinics, sessions, users } from "@/db/schema";
import type { ClinicMembershipRole, PlatformRole } from "@/db/schema";
import { hashSessionToken, newOpaqueToken } from "./crypto";

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEV_COOKIE = "network_health_session";
const PROD_COOKIE = "__Host-network_health_session";

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? PROD_COOKIE : DEV_COOKIE;
}

export type CurrentUser = {
  id: string;
  sessionId: string;
  mfaVerified: boolean;
  email: string;
  displayName: string;
  platformRole: PlatformRole;
  memberships: Array<{
    clinicId: string;
    clinicName: string;
    role: ClinicMembershipRole;
  }>;
};

export async function createSession(
  userId: string,
  mfaVerified = false,
  connection: Pick<typeof db, "insert"> = db,
): Promise<{ token: string; expiresAt: Date }> {
  const token = newOpaqueToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await connection.insert(sessions).values({
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
    mfaVerifiedAt: mfaVerified ? new Date() : null,
  });
  return { token, expiresAt };
}

export async function revokeSession(token: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(sessions.tokenHash, hashSessionToken(token)),
        isNull(sessions.revokedAt),
      ),
    );
}

async function resolveCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(sessionCookieName())?.value;
  if (!token || token.length > 128) return null;
  const now = new Date();
  const [identity] = await db
    .select({
      id: users.id,
      sessionId: sessions.id,
      mfaVerifiedAt: sessions.mfaVerifiedAt,
      email: users.email,
      displayName: users.displayName,
      platformRole: users.platformRole,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashSessionToken(token)),
        gt(sessions.expiresAt, now),
        isNull(sessions.revokedAt),
        isNull(users.disabledAt),
      ),
    )
    .limit(1);
  if (!identity) return null;

  const memberships = await db
    .select({
      clinicId: clinics.id,
      clinicName: clinics.name,
      role: clinicMemberships.role,
    })
    .from(clinicMemberships)
    .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
    .where(
      and(
        eq(clinicMemberships.userId, identity.id),
        eq(clinicMemberships.active, true),
        eq(clinics.status, "active"),
      ),
    );

  return {
    ...identity,
    mfaVerified: Boolean(identity.mfaVerifiedAt),
    memberships,
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    return await resolveCurrentUser();
  } catch {
    throw new Error("Authentication unavailable");
  }
}
