import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clinics } from "@/db/schema";

const publicFields = {
  slug: clinics.slug, name: clinics.name, treatmentCategory: clinics.treatmentCategory,
  description: clinics.description, publicPhone: clinics.publicPhone, publicAddress: clinics.publicAddress,
};

export async function listPublicClinics() {
  return db.select(publicFields).from(clinics).where(eq(clinics.status, "active")).orderBy(asc(clinics.name)).limit(100);
}

export async function getPublicClinic(slug: string) {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  const [clinic] = await db.select(publicFields).from(clinics)
    .where(and(eq(clinics.slug, slug), eq(clinics.status, "active"))).limit(1);
  return clinic ?? null;
}
