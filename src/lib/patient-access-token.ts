import { and, eq, gt, isNull } from "drizzle-orm";

import { db } from "@/db";
import { auditLog, patientAccessTokens, patientAccounts, patients } from "@/db/schema";
import { hashPatientToken, makePatientToken, patientTokenExpiry } from "@/lib/patient-access-token-rules";

export type PatientAccessPurpose = "activation" | "portal_access";

export async function createPatientAccessToken(patientId: number, clinicId: number, purpose: PatientAccessPurpose, createdByUserId: number) {
  const rawToken = makePatientToken();
  const now = new Date();
  const expiresAt = patientTokenExpiry(now);
  const result = await db.transaction(async (tx) => {
    const [patient] = await tx.select({ id: patients.id }).from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt)))
      .for("update").limit(1);
    if (!patient) return null;
    let [account] = await tx.select({ id: patientAccounts.id }).from(patientAccounts)
      .where(and(eq(patientAccounts.patientId, patientId), eq(patientAccounts.clinicId, clinicId))).limit(1);
    if (!account) {
      [account] = await tx.insert(patientAccounts).values({ clinicId, patientId }).returning({ id: patientAccounts.id });
    }
    await tx.update(patientAccessTokens).set({ consumedAt: now })
      .where(and(eq(patientAccessTokens.patientId, patientId), eq(patientAccessTokens.clinicId, clinicId), eq(patientAccessTokens.purpose, purpose), isNull(patientAccessTokens.consumedAt)));
    const [token] = await tx.insert(patientAccessTokens).values({
      clinicId, patientId, tokenHash: hashPatientToken(rawToken), purpose, expiresAt, createdByUserId, createdAt: now,
    }).returning({ id: patientAccessTokens.id });
    await tx.insert(auditLog).values({
      clinicId,
      actorId: createdByUserId,
      action: `patient.${purpose}.link.create`,
      entity: "patient_access_tokens",
      entityId: String(token.id),
      diff: JSON.stringify({ purpose, expiresAt }),
    });
    return token;
  });
  return result ? { rawToken, expiresAt } : null;
}

export async function consumePatientAccessToken(rawToken: string, purpose: PatientAccessPurpose) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) return null;
  const tokenHash = hashPatientToken(rawToken);
  const now = new Date();
  return db.transaction(async (tx) => {
    const [token] = await tx.select({ id: patientAccessTokens.id, patientId: patientAccessTokens.patientId, clinicId: patientAccessTokens.clinicId })
      .from(patientAccessTokens)
      .where(and(eq(patientAccessTokens.tokenHash, tokenHash), eq(patientAccessTokens.purpose, purpose),
        isNull(patientAccessTokens.consumedAt), gt(patientAccessTokens.expiresAt, now)))
      .for("update").limit(1);
    if (!token) return null;
    const [patient] = await tx.select({ id: patients.id }).from(patients)
      .where(and(eq(patients.id, token.patientId), eq(patients.clinicId, token.clinicId!), eq(patients.status, "active"), isNull(patients.deletedAt)))
      .limit(1);
    if (!patient) return null;
    const [account] = await tx.select({ id: patientAccounts.id }).from(patientAccounts)
      .where(and(eq(patientAccounts.patientId, token.patientId), eq(patientAccounts.clinicId, token.clinicId!))).limit(1);
    if (!account) return null;
    const [consumed] = await tx.update(patientAccessTokens).set({ consumedAt: now })
      .where(and(eq(patientAccessTokens.id, token.id), eq(patientAccessTokens.clinicId, token.clinicId!), isNull(patientAccessTokens.consumedAt), gt(patientAccessTokens.expiresAt, now)))
      .returning({ id: patientAccessTokens.id });
    if (!consumed) return null;
    await tx.insert(auditLog).values({
      clinicId: token.clinicId,
      patientAccountId: account.id,
      action: `patient.${purpose}.link.consume`,
      entity: "patient_access_tokens",
      entityId: String(token.id),
      diff: JSON.stringify({ purpose }),
    });
    return { patientId: token.patientId, patientAccountId: account.id, clinicId: token.clinicId! };
  });
}

export async function activatePatientWithToken(rawToken: string, makePasswordHash: () => Promise<string>) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) return null;
  const now = new Date();
  const tokenHash = hashPatientToken(rawToken);
  return db.transaction(async (tx) => {
    const [token] = await tx.select({ id: patientAccessTokens.id, patientId: patientAccessTokens.patientId, clinicId: patientAccessTokens.clinicId })
      .from(patientAccessTokens)
      .where(and(eq(patientAccessTokens.tokenHash, tokenHash), eq(patientAccessTokens.purpose, "activation"),
        isNull(patientAccessTokens.consumedAt), gt(patientAccessTokens.expiresAt, now)))
      .for("update").limit(1);
    if (!token) return null;
    const [account] = await tx.select({ id: patientAccounts.id }).from(patientAccounts)
      .where(and(eq(patientAccounts.patientId, token.patientId), eq(patientAccounts.clinicId, token.clinicId!))).for("update").limit(1);
    const [patient] = await tx.select({ id: patients.id }).from(patients)
      .where(and(eq(patients.id, token.patientId), eq(patients.clinicId, token.clinicId!), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
    if (!account || !patient) return null;
    // A one-time token and active account are locked before expensive hashing.
    const passwordHash = await makePasswordHash();
    const [consumed] = await tx.update(patientAccessTokens).set({ consumedAt: now })
      .where(and(eq(patientAccessTokens.id, token.id), eq(patientAccessTokens.clinicId, token.clinicId!), isNull(patientAccessTokens.consumedAt), gt(patientAccessTokens.expiresAt, now)))
      .returning({ id: patientAccessTokens.id });
    if (!consumed) return null;
    await tx.update(patientAccounts).set({ passwordHash, activatedAt: now, lastLoginAt: now })
      .where(and(eq(patientAccounts.id, account.id), eq(patientAccounts.clinicId, token.clinicId!)));
    await tx.insert(auditLog).values({
      clinicId: token.clinicId,
      patientAccountId: account.id,
      action: "patient.activation.complete",
      entity: "patient_accounts",
      entityId: String(account.id),
    });
    return { patientId: patient.id, clinicId: token.clinicId! };
  });
}
