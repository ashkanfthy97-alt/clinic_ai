import { validInsuranceSearchFilters, type InsuranceSearchFilters, type InsuranceContracts } from "@/lib/insurance";
import "server-only";
import { and, asc, eq, sql, type SQLWrapper } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicPractitioners, clinics, clinicBranches, practitionerBranches, serviceBranches, servicePractitioners, services } from "@/db/schema";

import { normalizePublicSearchQuery } from "./search";

const publicFields = {
  id: clinics.id,
  insuranceContracts: clinics.insuranceContracts,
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

export async function getPublicBookingCatalog(clinicId: string) {
  const branches = await db.select({ id: clinicBranches.id, name: clinicBranches.name, city: clinicBranches.city, address: clinicBranches.address, timeZone: clinicBranches.timeZone }).from(clinicBranches).innerJoin(clinics, eq(clinics.id, clinicBranches.clinicId)).where(and(eq(clinicBranches.clinicId, clinicId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).orderBy(asc(clinicBranches.name));
  const rows = await db.select({ branchId: serviceBranches.branchId, practitionerId: clinicPractitioners.id, practitionerName: clinicPractitioners.displayName, serviceId: services.id, serviceName: services.name, durationMinutes: services.durationMinutes, priceAmount: services.priceAmount, currency: services.currency, bookingPolicy: services.bookingPolicy, cancellationPolicy: services.cancellationPolicy, confirmationMode: services.confirmationMode }).from(services).innerJoin(serviceBranches, and(eq(serviceBranches.serviceId, services.id), eq(serviceBranches.clinicId, services.clinicId))).innerJoin(servicePractitioners, and(eq(servicePractitioners.serviceId, services.id), eq(servicePractitioners.clinicId, services.clinicId))).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, servicePractitioners.practitionerId), eq(clinicPractitioners.clinicId, services.clinicId))).innerJoin(practitionerBranches, and(eq(practitionerBranches.practitionerId, clinicPractitioners.id), eq(practitionerBranches.clinicId, services.clinicId), eq(practitionerBranches.branchId, serviceBranches.branchId))).innerJoin(clinicBranches, and(eq(clinicBranches.id, serviceBranches.branchId), eq(clinicBranches.clinicId, services.clinicId))).innerJoin(clinics, eq(clinics.id, services.clinicId)).where(and(eq(services.clinicId, clinicId), eq(services.status, "published"), eq(clinicPractitioners.active, true), eq(clinicPractitioners.credentialVerified, true), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).orderBy(asc(services.name), asc(clinicPractitioners.displayName));
  return { branches, combinations: rows };
}

export type PublicClinicSearchResult = {
  insuranceContracts: InsuranceContracts;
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

export function buildPublicClinicSearchSql(query: string, limit = 100, insuranceFilters: InsuranceSearchFilters = {}) {
  const normalized = normalizePublicSearchQuery(query);
  const boundedLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(100, Math.floor(limit)))
    : 100;
  const pattern = `%${(normalized ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  return sql`SELECT ${clinics.insuranceContracts} AS "insuranceContracts", ${clinics.slug} AS "slug", ${clinics.name} AS "name",
    ${clinics.treatmentCategory} AS "treatmentCategory", ${clinicBranches.id} AS "branchId",
    ${clinicBranches.name} AS "branchName", ${clinicBranches.buildingName} AS "buildingName",
    ${clinicBranches.city} AS "city", ${clinicBranches.address} AS "address", ${clinicBranches.timeZone} AS "timeZone"
    FROM ${clinics} INNER JOIN ${clinicBranches} ON ${clinicBranches.clinicId} = ${clinics.id}
    WHERE ${clinics.status} = ${"active"} AND ${clinics.profileStatus} = ${"published"}
      AND ${clinicBranches.active} = ${true} AND ${clinicBranches.isPublished} = ${true}
      AND ${validInsuranceSearchFilters(insuranceFilters)}
      AND ${insuranceFilters.baseInsurance ? sql`${clinics.insuranceContracts}->'base' @> ${JSON.stringify([insuranceFilters.baseInsurance])}::jsonb` : sql`true`}
      AND ${insuranceFilters.supplementaryInsurance ? sql`${clinics.insuranceContracts}->'supplementary' @> ${JSON.stringify([insuranceFilters.supplementaryInsurance])}::jsonb` : sql`true`}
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
  insuranceFilters: InsuranceSearchFilters = {},
): Promise<PublicClinicSearchResult[]> {
  const result = await db.execute(buildPublicClinicSearchSql(query, limit, insuranceFilters));
  return result.rows as PublicClinicSearchResult[];
}
