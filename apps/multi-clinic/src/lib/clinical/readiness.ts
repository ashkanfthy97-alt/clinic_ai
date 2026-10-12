import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, appointmentRequests, clinicBranches, clinics, clinicPractitioners, practitionerBranches, services, serviceBranches, servicePractitioners, weeklySchedules } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";

export async function getClinicReadiness(scope: AuthorizedClinicScope) {
  if (scope.role !== "owner" && scope.role !== "manager") throw new AuthorizationError();
  await assertClinicScope(scope, ["owner", "manager"]);
  const [clinic] = await db.select({ status: clinics.status, profileStatus: clinics.profileStatus }).from(clinics).where(eq(clinics.id, scope.clinicId)).limit(1);
  if (!clinic) throw new AuthorizationError();
  const [branch] = await db.select({ id: clinicBranches.id }).from(clinicBranches).where(and(eq(clinicBranches.clinicId, scope.clinicId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true))).limit(1);
  const [service] = await db.select({ id: services.id }).from(services).innerJoin(serviceBranches, and(eq(serviceBranches.serviceId, services.id), eq(serviceBranches.clinicId, services.clinicId))).where(and(eq(services.clinicId, scope.clinicId), eq(services.status, "published"), eq(serviceBranches.branchId, branch?.id ?? "00000000-0000-0000-0000-000000000000"))).limit(1);
  const [practitioner] = service ? await db.select({ id: clinicPractitioners.id }).from(clinicPractitioners)
    .innerJoin(servicePractitioners, and(eq(servicePractitioners.practitionerId, clinicPractitioners.id), eq(servicePractitioners.clinicId, clinicPractitioners.clinicId)))
    .innerJoin(practitionerBranches, and(eq(practitionerBranches.practitionerId, clinicPractitioners.id), eq(practitionerBranches.clinicId, clinicPractitioners.clinicId)))
    .where(and(eq(clinicPractitioners.clinicId, scope.clinicId), eq(servicePractitioners.serviceId, service.id), eq(practitionerBranches.branchId, branch!.id), eq(clinicPractitioners.active, true), eq(clinicPractitioners.credentialVerified, true))).limit(1) : [];
  const [schedule] = practitioner ? await db.select({ id: weeklySchedules.id }).from(weeklySchedules).where(and(eq(weeklySchedules.clinicId, scope.clinicId), eq(weeklySchedules.branchId, branch!.id), eq(weeklySchedules.practitionerId, practitioner.id), eq(weeklySchedules.active, true))).limit(1) : [];
  const profilePublished = clinic.status === "active" && clinic.profileStatus === "published";
  const checks = [
    { key: "profile", label: "پروفایل کلینیک فعال و منتشرشده", ready: profilePublished },
    { key: "branch", label: "شعبه فعال و منتشرشده", ready: Boolean(branch) },
    { key: "service", label: "خدمت منتشرشده و متصل به شعبه", ready: Boolean(service) },
    { key: "practitioner", label: "پزشک فعال و تأییدشده برای خدمت", ready: Boolean(practitioner) },
    { key: "schedule", label: "برنامهٔ زمانی پزشک برای شعبه", ready: Boolean(schedule) },
  ];
  return { publicListingReady: profilePublished, bookingReady: checks.every((check) => check.ready), checks };
}

export async function getClinicAggregateReport(scope: AuthorizedClinicScope, from: Date, through: Date) {
  if (scope.role !== "owner" && scope.role !== "manager") throw new AuthorizationError();
  await assertClinicScope(scope, ["owner", "manager"]);
  if (!(from instanceof Date) || !(through instanceof Date) || !Number.isFinite(from.getTime()) || !Number.isFinite(through.getTime()) || through <= from || through.getTime() - from.getTime() > 90 * 86400_000) throw new Error("Invalid report window");
  const appointmentRows = await db.select({ status: appointments.status, count: sql<number>`count(*)::int` }).from(appointments)
    .where(and(eq(appointments.clinicId, scope.clinicId), gte(appointments.startsAt, from), lt(appointments.startsAt, through))).groupBy(appointments.status);
  const requestRows = await db.select({ status: appointmentRequests.status, count: sql<number>`count(*)::int` }).from(appointmentRequests)
    .where(and(eq(appointmentRequests.clinicId, scope.clinicId), gte(appointmentRequests.createdAt, from), lt(appointmentRequests.createdAt, through))).groupBy(appointmentRequests.status);
  return { from: from.toISOString(), through: through.toISOString(), appointments: Object.fromEntries(appointmentRows.map((row) => [row.status, row.count])), contactRequests: Object.fromEntries(requestRows.map((row) => [row.status, row.count])) };
}
