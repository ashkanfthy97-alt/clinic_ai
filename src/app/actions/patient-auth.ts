"use server";

import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { patientAccounts, patients } from "@/db/schema";
import { normalizePatientIdentifier, resolvePatientCredentials } from "@/lib/patient-auth-rules";
import { clearPatientRateLimit, consumePatientRateLimit } from "@/lib/patient-rate-limit";
import { createPatientSession, destroyPatientSession } from "@/lib/patient-session";
import { activatePatientWithToken, consumePatientAccessToken } from "@/lib/patient-access-token";
import { hashPassword } from "@/lib/password";
import { t } from "@/lib/i18n";

export type PatientLoginState = { error?: string };

export async function loginPatient(_previous: PatientLoginState, formData: FormData): Promise<PatientLoginState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const normalized = normalizePatientIdentifier(identifier);
  if (!normalized || !password || password.length > 256) return { error: t.portal.invalidLogin };
  if (!await consumePatientRateLimit(`login:${normalized}`)) return { error: t.portal.invalidLogin };

  const identityCondition = normalized.startsWith("email:")
    ? sql`lower(${patients.email}) = ${normalized.slice(6)}`
    : sql`right(regexp_replace(translate(${patients.phone}, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), 10) = ${normalized.slice(6)}`;
  const rows = await db.select({
    patientId: patients.id,
    fullName: sql<string>`${patients.firstName} || ' ' || ${patients.lastName}`,
    phone: patients.phone,
    email: patients.email,
    passwordHash: patientAccounts.passwordHash,
    activatedAt: patientAccounts.activatedAt,
    status: patients.status,
    deletedAt: patients.deletedAt,
  }).from(patientAccounts)
    .innerJoin(patients, sql`${patientAccounts.patientId} = ${patients.id}`)
    .where(identityCondition);

  const account = resolvePatientCredentials(rows.map((row) => ({
    patientId: row.patientId,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    passwordHash: row.passwordHash,
    active: row.activatedAt !== null && row.status === "active" && row.deletedAt === null,
  })), identifier, password);
  if (!account) return { error: t.portal.invalidLogin };
  await clearPatientRateLimit(`login:${normalized}`);

  await db.update(patientAccounts).set({ lastLoginAt: new Date() })
    .where(sql`${patientAccounts.patientId} = ${account.patientId}`);
  await createPatientSession({ patientId: account.patientId, authMethod: "password" });
  redirect("/portal");
}

export async function logoutPatient() {
  await destroyPatientSession();
  redirect("/portal/login");
}

export async function redeemPatientPortalLink(rawToken: string): Promise<PatientLoginState> {
  const redeemed = await consumePatientAccessToken(rawToken, "portal_access");
  if (!redeemed) return { error: t.portal.invalidToken };
  await createPatientSession({ patientId: redeemed.patientId, authMethod: "magic_link" });
  redirect("/portal");
}

export async function activatePatientAccount(_previous: PatientLoginState, formData: FormData): Promise<PatientLoginState> {
  const rawToken = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (password.length < 10 || password.length > 256 || password !== confirmation) {
    return { error: t.portal.passwordMismatch };
  }
  const activated = await activatePatientWithToken(rawToken, hashPassword(password));
  if (!activated) return { error: t.portal.activationFailed };
  await createPatientSession({ patientId: activated.patientId, authMethod: "password" });
  redirect("/portal");
}
