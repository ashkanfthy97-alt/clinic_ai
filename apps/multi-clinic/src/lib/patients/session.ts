import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { patientIdentities, patientSessions } from "@/db/schema";
function hash(token: string) {
  const secret = process.env.PATIENT_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Patient services unavailable");
  return createHmac("sha256", secret).update(token).digest("hex");
}
export function patientSessionCookieName() {
  return process.env.NODE_ENV === "production" ? "__Host-network_health_patient" : "network_health_patient";
}
export async function createPatientSession(patientId: string, connection?: Pick<typeof db, "insert">): Promise<{token:string;expiresAt:Date}> {
  if(!connection) return db.transaction(async tx=>{
    const [patient]=await tx.select({disabledAt:patientIdentities.disabledAt}).from(patientIdentities).where(eq(patientIdentities.id,patientId)).for("no key update").limit(1);
    if(!patient||patient.disabledAt)throw new Error("Patient services unavailable");
    return createPatientSession(patientId,tx);
  });
  const token = randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + 30 * 86400000);
  await connection.insert(patientSessions).values({ patientId, tokenHash: hash(token), expiresAt });
  return { token, expiresAt };
}
export async function resolvePatientSession(token: string) {
  if (typeof token !== "string" || token.length < 32 || token.length > 128) return null;
  const [session] = await db.select({ id: patientIdentities.id, sessionId:patientSessions.id, phoneLookupHash: patientIdentities.phoneLookupHash })
    .from(patientSessions).innerJoin(patientIdentities, eq(patientIdentities.id, patientSessions.patientId))
    .where(and(eq(patientSessions.tokenHash, hash(token)), gt(patientSessions.expiresAt, new Date()), isNull(patientSessions.revokedAt), isNull(patientIdentities.disabledAt))).limit(1);
  return session ? {...session, phoneVerified:Boolean(session.phoneLookupHash),phoneLookupHash:session.phoneLookupHash??""} : null;
}
export async function revokePatientSession(token: string) {
  await db.update(patientSessions).set({ revokedAt: new Date() }).where(and(eq(patientSessions.tokenHash, hash(token)), isNull(patientSessions.revokedAt)));
}
