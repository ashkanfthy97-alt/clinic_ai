import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { patientIdentities } from "@/db/schema";
import { normalizeIranianMobile } from "./phone-format";
export { normalizeIranianMobile } from "./phone-format";
export type { E164Mobile } from "./phone-format";

function secret(name: string) {
  const value = process.env[name];
  if (!value || value.length < 32) throw new Error("Patient services unavailable");
  return value;
}
export function patientPhoneLookupHash(mobile: string): string {
  return createHmac("sha256", secret("PATIENT_PHONE_LOOKUP_SECRET")).update(mobile).digest("hex");
}
export function encryptPatientPhone(mobile: string): string {
  const key = Buffer.from(secret("PATIENT_PHONE_ENCRYPTION_KEY"), "hex");
  if (key.length !== 32) throw new Error("Patient services unavailable");
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(mobile, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}
export function decryptPatientPhone(ciphertext: string): string {
  const [iv, tag, data, extra] = ciphertext.split(".");
  if (!iv || !tag || !data || extra) throw new Error("Patient data unavailable");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(secret("PATIENT_PHONE_ENCRYPTION_KEY"), "hex"), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
export async function getOrCreatePatient(rawMobile: unknown) {
  const mobile = normalizeIranianMobile(rawMobile);
  if (!mobile) throw new Error("Invalid mobile");
  const lookup = patientPhoneLookupHash(mobile);
  const [current] = await db.select().from(patientIdentities).where(eq(patientIdentities.phoneLookupHash, lookup)).limit(1);
  if (current) return { id: current.id, phoneLookupHash: lookup };
  const [created] = await db.insert(patientIdentities).values({ phoneCiphertext: encryptPatientPhone(mobile), phoneLookupHash: lookup }).onConflictDoNothing().returning({ id: patientIdentities.id });
  if (created) return { id: created.id, phoneLookupHash: lookup };
  const [raced] = await db.select({ id: patientIdentities.id }).from(patientIdentities).where(eq(patientIdentities.phoneLookupHash, lookup)).limit(1);
  if (!raced) throw new Error("Patient services unavailable");
  return { id: raced.id, phoneLookupHash: lookup };
}
