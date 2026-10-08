import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clinics } from "@/db/schema";

/** A slug selects a public tenant; the returned database id is the only scope used by queries. */
export async function resolvePublicClinicId(slug = "meshgin-clinic"): Promise<number | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const [clinic] = await db.select({ id: clinics.id }).from(clinics)
    .where(and(eq(clinics.slug, slug), eq(clinics.status, "active"))).limit(1);
  return clinic?.id ?? null;
}
