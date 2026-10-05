import { createHmac, timingSafeEqual } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { db } from "@/db";
import { patientAccounts, patients } from "@/db/schema";
import { PATIENT_SESSION_COOKIE } from "@/lib/session-cookie";
import { t } from "@/lib/i18n";

const MAX_AGE = 60 * 60 * 12;
export type PatientSession = { patientId: number; patientAccountId: number; fullName: string; phone: string; authMethod: "password" | "magic_link" };
type SessionPayload = { patientId: number; authMethod: PatientSession["authMethod"]; issuedAt: number };

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set.");
  return value;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function encode(payload: SessionPayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(value: string | undefined): SessionPayload | null {
  if (!value) return null;
  const [body, signature] = value.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (!Number.isSafeInteger(parsed.patientId) || parsed.patientId <= 0 ||
      (parsed.authMethod !== "password" && parsed.authMethod !== "magic_link") ||
      !Number.isSafeInteger(parsed.issuedAt) || parsed.issuedAt > Date.now() || Date.now() - parsed.issuedAt > MAX_AGE * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function createPatientSession(session: Omit<SessionPayload, "issuedAt">) {
  const store = await cookies();
  store.set(PATIENT_SESSION_COOKIE, encode({ ...session, issuedAt: Date.now() }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroyPatientSession() {
  const store = await cookies();
  store.delete(PATIENT_SESSION_COOKIE);
}

export const getPatientSession = cache(async (): Promise<PatientSession | null> => {
  const store = await cookies();
  const payload = decode(store.get(PATIENT_SESSION_COOKIE)?.value);
  if (!payload) return null;
  const [row] = await db.select({
    patientId: patients.id,
    patientAccountId: patientAccounts.id,
    firstName: patients.firstName,
    lastName: patients.lastName,
    phone: patients.phone,
  }).from(patientAccounts)
    .innerJoin(patients, eq(patientAccounts.patientId, patients.id))
    .where(and(eq(patientAccounts.patientId, payload.patientId), eq(patients.status, "active"), isNull(patients.deletedAt)))
    .limit(1);
  if (!row) return null;
  return { patientId: row.patientId, patientAccountId: row.patientAccountId, fullName: `${row.firstName} ${row.lastName}`, phone: row.phone, authMethod: payload.authMethod };
});

export async function requirePatientSession(): Promise<PatientSession> {
  const session = await getPatientSession();
  if (!session) throw new Error(t.a11y.unauthorized);
  return session;
}
