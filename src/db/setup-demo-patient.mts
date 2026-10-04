import "./env.mts";

import { eq } from "drizzle-orm";

import { db } from "./index";
import { patientAccounts, patients } from "./schema";
import { hashPassword } from "@/lib/password";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname)) {
  throw new Error("Demo patient setup only runs against a local development database.");
}

try {
  const [patient] = await db.select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName, email: patients.email })
    .from(patients).where(eq(patients.code, "PAT-0001")).limit(1);
  const isKnownDemoRecord = patient && (
    (patient.firstName === "مریم" && patient.lastName === "احمدی" && patient.email === "maryam.ahmadi@clinic.test") ||
    (patient.firstName === "Lucía" && patient.lastName === "Fernández" && patient.email === "lucia.fernandez@example.com")
  );
  if (!isKnownDemoRecord || !patient) {
    throw new Error("The expected local demo patient PAT-0001 was not found; no patient data was changed.");
  }
  const passwordHash = hashPassword("patient123");
  const activatedAt = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(patientAccounts).values({
      patientId: patient.id,
      passwordHash,
      activatedAt,
    }).onConflictDoUpdate({
      target: patientAccounts.patientId,
      set: { passwordHash, activatedAt },
    });
  });
  console.log(`Development portal login configured for ${patient.email}.`);
} finally {
  await db.$client.end();
}
