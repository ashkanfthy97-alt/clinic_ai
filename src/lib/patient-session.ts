import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { db } from "@/db";
import { clinics, patientAccounts, patientSessions, patients } from "@/db/schema";
import { PATIENT_SESSION_COOKIE } from "@/lib/session-cookie";
import { t } from "@/lib/i18n";

const MAX_AGE = 60 * 60 * 12;
export type PatientSession = { patientId: number; patientAccountId: number; clinicId: number; fullName: string; phone: string; authMethod: "password" | "magic_link" | "phone_otp" };
type SessionPayload = { token: string; authMethod: PatientSession["authMethod"]; issuedAt: number; expiresAt: number };

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set.");
  return value;
}

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
function sign(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
function encode(payload: SessionPayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(value: string | undefined, now = Date.now()): SessionPayload | null {
  if (!value || value.length > 1024) return null;
  const [body, signature, ...extra] = value.split(".");
  if (!body || !signature || extra.length) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (!/^[A-Za-z0-9_-]{43}$/.test(parsed.token) ||
      (parsed.authMethod !== "password" && parsed.authMethod !== "magic_link" && parsed.authMethod !== "phone_otp") ||
      !Number.isSafeInteger(parsed.issuedAt) || !Number.isSafeInteger(parsed.expiresAt) ||
      parsed.issuedAt > now || parsed.expiresAt <= now || parsed.expiresAt <= parsed.issuedAt ||
      parsed.expiresAt - parsed.issuedAt > MAX_AGE * 1000) return null;
    return parsed;
  } catch { return null; }
}

export async function createPatientSession(session: Pick<PatientSession, "patientId" | "authMethod">) {
  const [account] = await db.select({
    id: patientAccounts.id, patientId: patients.id, clinicId: patients.clinicId,
    accountClinicId: patientAccounts.clinicId, clinicStatus: clinics.status, passwordHash: patientAccounts.passwordHash,
  }).from(patientAccounts).innerJoin(patients, eq(patientAccounts.patientId, patients.id))
    .innerJoin(clinics, eq(clinics.id, patients.clinicId))
    .where(and(eq(patientAccounts.patientId, session.patientId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
  if (!account || !account.clinicId || account.accountClinicId !== account.clinicId || account.clinicStatus !== "active") throw new Error(t.a11y.unauthorized);

  const issuedAt = Date.now();
  const payload: SessionPayload = {
    token: randomBytes(32).toString("base64url"),
    authMethod: session.authMethod,
    issuedAt,
    expiresAt: issuedAt + MAX_AGE * 1000,
  };
  await db.insert(patientSessions).values({
    patientAccountId: account.id,
    clinicId: account.clinicId,
    tokenHash: hash(payload.token),
    passwordFingerprint: hash(account.passwordHash ?? ""),
    expiresAt: new Date(payload.expiresAt),
  });

  const store = await cookies();
  store.set(PATIENT_SESSION_COOKIE, encode(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroyPatientSession() {
  const store = await cookies();
  const payload = decode(store.get(PATIENT_SESSION_COOKIE)?.value);
  if (payload) {
    await db.update(patientSessions).set({ revokedAt: new Date() })
      .where(eq(patientSessions.tokenHash, hash(payload.token)));
  }
  store.delete(PATIENT_SESSION_COOKIE);
}

export const getPatientSession = cache(async (): Promise<PatientSession | null> => {
  const store = await cookies();
  const payload = decode(store.get(PATIENT_SESSION_COOKIE)?.value);
  if (!payload) return null;

  const [stored] = await db.select().from(patientSessions)
    .where(and(eq(patientSessions.tokenHash, hash(payload.token)), isNull(patientSessions.revokedAt), gt(patientSessions.expiresAt, new Date())))
    .limit(1);
  if (!stored || stored.expiresAt.getTime() !== payload.expiresAt) return null;

  const [row] = await db.select({
    patientId: patients.id,
    patientAccountId: patientAccounts.id,
    clinicId: patients.clinicId,
    accountClinicId: patientAccounts.clinicId,
    clinicStatus: clinics.status,
    passwordHash: patientAccounts.passwordHash,
    firstName: patients.firstName,
    lastName: patients.lastName,
    phone: patients.phone,
  }).from(patientAccounts)
    .innerJoin(patients, eq(patientAccounts.patientId, patients.id))
    .innerJoin(clinics, eq(clinics.id, patients.clinicId))
    .where(and(eq(patientAccounts.id, stored.patientAccountId), eq(patients.status, "active"), isNull(patients.deletedAt)))
    .limit(1);
  if (!row || !stored.clinicId || row.clinicId !== stored.clinicId || row.accountClinicId !== stored.clinicId || row.clinicStatus !== "active" || stored.passwordFingerprint !== hash(row.passwordHash ?? "")) return null;
  return { patientId: row.patientId, patientAccountId: row.patientAccountId, clinicId: stored.clinicId, fullName: `${row.firstName} ${row.lastName}`, phone: row.phone, authMethod: payload.authMethod };
});

export async function requirePatientSession(): Promise<PatientSession> {
  const session = await getPatientSession();
  if (!session) throw new Error(t.a11y.unauthorized);
  return session;
}
