import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, appointmentRequests, clinicBranches, clinics, clinicPractitioners, practitionerBranches, services, serviceBranches, servicePractitioners } from "@/db/schema";
import { generateBookableSlots } from "@/lib/availability/generate";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";

export async function getClinicReadiness(scope: AuthorizedClinicScope) {
  if (scope.role !== "owner" && scope.role !== "manager" && scope.role !== "doctor") throw new AuthorizationError();
  await assertClinicScope(scope, ["owner", "manager", "doctor"]);
  const [clinic] = await db.select({ status: clinics.status, profileStatus: clinics.profileStatus }).from(clinics).where(eq(clinics.id, scope.clinicId)).limit(1);
  if (!clinic) throw new AuthorizationError();
  const [branch] = await db.select({ id: clinicBranches.id }).from(clinicBranches).where(and(eq(clinicBranches.clinicId, scope.clinicId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true))).limit(1);
  const candidates = await db.select({ branchId: clinicBranches.id, serviceId: services.id, practitionerId: clinicPractitioners.id })
    .from(clinicBranches)
    .innerJoin(serviceBranches, and(eq(serviceBranches.clinicId, clinicBranches.clinicId), eq(serviceBranches.branchId, clinicBranches.id)))
    .innerJoin(services, and(eq(services.clinicId, serviceBranches.clinicId), eq(services.id, serviceBranches.serviceId)))
    .innerJoin(servicePractitioners, and(eq(servicePractitioners.clinicId, services.clinicId), eq(servicePractitioners.serviceId, services.id)))
    .innerJoin(clinicPractitioners, and(eq(clinicPractitioners.clinicId, servicePractitioners.clinicId), eq(clinicPractitioners.id, servicePractitioners.practitionerId)))
    .innerJoin(practitionerBranches, and(eq(practitionerBranches.clinicId, clinicPractitioners.clinicId), eq(practitionerBranches.practitionerId, clinicPractitioners.id), eq(practitionerBranches.branchId, clinicBranches.id)))
    .where(and(eq(clinicBranches.clinicId, scope.clinicId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(services.status, "published"), eq(clinicPractitioners.active, true), eq(clinicPractitioners.credentialVerified, true)));
  let hasBookingSchedule = false;
  const from = new Date();
  const through = new Date(from.getTime() + 90 * 86400_000);
  for (const candidate of candidates) {
    const slots = await generateBookableSlots({ branchId: candidate.branchId, practitionerId: candidate.practitionerId, serviceId: candidate.serviceId, from, through });
    if (slots.length) { hasBookingSchedule = true; break; }
  }
  const service = candidates.length > 0;
  const practitioner = candidates.length > 0;
  const profilePublished = clinic.status === "active" && clinic.profileStatus === "published";
  const checks = [
    { key: "profile", label: "پروفایل کلینیک فعال و منتشرشده", ready: profilePublished },
    { key: "branch", label: "شعبه فعال و منتشرشده", ready: Boolean(branch) },
    { key: "service", label: "خدمت منتشرشده و متصل به شعبه", ready: Boolean(service) },
    { key: "practitioner", label: "پزشک فعال و تأییدشده برای خدمت", ready: Boolean(practitioner) },
    { key: "schedule", label: "ساعت کاری شعبه و برنامهٔ پزشک برای شعبه", ready: hasBookingSchedule },
  ];
  return { publicListingReady: profilePublished, bookingReady: checks.every((check) => check.ready), checks };
}

export async function getClinicAggregateReport(scope: AuthorizedClinicScope, from: Date, through: Date) {
  if (scope.role !== "owner" && scope.role !== "manager" && scope.role !== "doctor") throw new AuthorizationError();
  await assertClinicScope(scope, ["owner", "manager", "doctor"]);
  if (!(from instanceof Date) || !(through instanceof Date) || !Number.isFinite(from.getTime()) || !Number.isFinite(through.getTime()) || through <= from || through.getTime() - from.getTime() > 90 * 86400_000) throw new Error("Invalid report window");
  const appointmentRows = await db.select({ status: appointments.status, count: sql<number>`count(*)::int` }).from(appointments)
    .where(and(eq(appointments.clinicId, scope.clinicId), gte(appointments.startsAt, from), lt(appointments.startsAt, through))).groupBy(appointments.status);
  const requestRows = await db.select({ status: appointmentRequests.status, count: sql<number>`count(*)::int` }).from(appointmentRequests)
    .where(and(eq(appointmentRequests.clinicId, scope.clinicId), gte(appointmentRequests.createdAt, from), lt(appointmentRequests.createdAt, through))).groupBy(appointmentRequests.status);
  return { from: from.toISOString(), through: through.toISOString(), appointments: Object.fromEntries(appointmentRows.map((row) => [row.status, row.count])), contactRequests: Object.fromEntries(requestRows.map((row) => [row.status, row.count])) };
}
