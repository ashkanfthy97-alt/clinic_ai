import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicApplications } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/auth/authorization";

export async function listPendingApplications() {
  await requirePlatformAdmin();
  return db.select({ id: clinicApplications.id, clinicName: clinicApplications.clinicName,
    treatmentCategory: clinicApplications.treatmentCategory, contactName: clinicApplications.contactName,
    contactEmail: clinicApplications.contactEmail, requestedSlug: clinicApplications.requestedSlug,
    publicAddress: clinicApplications.publicAddress, description: clinicApplications.description,
  }).from(clinicApplications).where(eq(clinicApplications.status, "pending"))
    .orderBy(asc(clinicApplications.createdAt)).limit(100);
}
