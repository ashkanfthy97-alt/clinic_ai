import "server-only";
import { and, asc, eq, sql, type SQLWrapper } from "drizzle-orm";
import { db } from "@/db/client";
import { clinics, clinicBranches } from "@/db/schema";

import { normalizePublicSearchQuery } from "./search";

const publicFields = {
  id: clinics.id,
  languages: clinics.languages,
  amenities: clinics.amenities,
  faq: clinics.faq,
  verifiedAttributes: clinics.verifiedAttributes,
  slug: clinics.slug,
  name: clinics.name,
  treatmentCategory: clinics.treatmentCategory,
  description: clinics.description,
  publicPhone: clinics.publicPhone,
  publicAddress: clinics.publicAddress,
};

export async function listPublicClinics() {
  return db
    .select(publicFields)
    .from(clinics)
    .where(
      and(eq(clinics.status, "active"), eq(clinics.profileStatus, "published")),
    )
    .orderBy(asc(clinics.name))
    .limit(100);
}

export async function getPublicClinic(slug: string) {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  const [clinic] = await db
    .select(publicFields)
    .from(clinics)
    .where(
      and(
        eq(clinics.slug, slug),
        eq(clinics.status, "active"),
        eq(clinics.profileStatus, "published"),
      ),
    )
    .limit(1);
  return clinic ?? null;
}

export type PublicClinicSearchResult = {
  slug: string;
  name: string;
  treatmentCategory: string;
  branchId: string;
  branchName: string;
  buildingName: string | null;
  city: string;
  address: string;
  timeZone: string;
};

// Normalize stored public text as well as input. Values remain bound parameters.
function normalizedPublicText(column: SQLWrapper) {
  return sql`trim(regexp_replace(translate(${column}, 'يك', 'یک'), '[[:space:]‌]+', ' ', 'g'))`;
}

export function buildPublicClinicSearchSql(query: string, limit = 100) {
  const normalized = normalizePublicSearchQuery(query);
  const boundedLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(100, Math.floor(limit)))
    : 100;
  const pattern = `%${(normalized ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  return sql`SELECT ${clinics.slug} AS "slug", ${clinics.name} AS "name",
    ${clinics.treatmentCategory} AS "treatmentCategory", ${clinicBranches.id} AS "branchId",
    ${clinicBranches.name} AS "branchName", ${clinicBranches.buildingName} AS "buildingName",
    ${clinicBranches.city} AS "city", ${clinicBranches.address} AS "address", ${clinicBranches.timeZone} AS "timeZone"
    FROM ${clinics} INNER JOIN ${clinicBranches} ON ${clinicBranches.clinicId} = ${clinics.id}
    WHERE ${clinics.status} = ${"active"} AND ${clinics.profileStatus} = ${"published"} AND ${clinicBranches.isPublished} = ${true}
      AND ${normalized !== null} AND (
        ${normalizedPublicText(clinics.name)} ILIKE ${pattern}
        OR ${normalizedPublicText(clinicBranches.name)} ILIKE ${pattern}
        OR ${normalizedPublicText(clinicBranches.buildingName)} ILIKE ${pattern})
    ORDER BY ${clinics.name}, ${clinics.slug}, ${clinicBranches.name}, ${clinicBranches.id}
    LIMIT ${boundedLimit}`;
}

export async function listPublicClinicSearchResults(
  query: string,
  limit?: number,
): Promise<PublicClinicSearchResult[]> {
  const result = await db.execute(buildPublicClinicSearchSql(query, limit));
  return result.rows as PublicClinicSearchResult[];
}
