import "server-only";
import { and, eq } from "drizzle-orm";
import { clinicPractitioners, clinics } from "@/db/schema";

/** Requires a joined clinic: editable specialty alone never grants clinical authority. */
export function verifiedClinicalPractitioner() {
  return and(eq(clinicPractitioners.active, true), eq(clinicPractitioners.credentialVerified, true), eq(clinicPractitioners.specialty, clinics.treatmentCategory), eq(clinics.status, "active"));
}
