import "server-only";
import { and, asc, eq, gte, lt, or } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, appointmentStatusHistory, auditEvents, clinicBranches, clinicPractitioners, patientIdentities, services } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import { wallTimeToUtc } from "@/lib/availability/generate";
import { isUuid } from "@/lib/http";
import { decryptPatientPhone } from "@/lib/patients/phone";
import { allowedStaffAppointmentActions, clinicCancellationReasons } from "./status";

export const staffAppointmentRoles = ["owner", "manager", "receptionist", "doctor"] as const;
export class AppointmentInputError extends Error {}
export class AppointmentTransitionError extends Error {}

export async function listStaffDayAppointments(scope: AuthorizedClinicScope, date: string, branchId?: string) {
  await assertClinicScope(scope, staffAppointmentRoles);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (branchId && !isUuid(branchId))) throw new AppointmentInputError();
  const branches = await db.select({ id: clinicBranches.id, name: clinicBranches.name, timeZone: clinicBranches.timeZone }).from(clinicBranches).where(eq(clinicBranches.clinicId, scope.clinicId)).orderBy(asc(clinicBranches.name));
  if (branchId && !branches.some((branch) => branch.id === branchId)) throw new AuthorizationError();
  const windows = branches.filter((branch) => !branchId || branch.id === branchId).map((branch) => {
    const from = wallTimeToUtc(date, 0, branch.timeZone), through = wallTimeToUtc(date, 1440, branch.timeZone);
    if (!from || !through) throw new AppointmentInputError();
    return and(eq(appointments.branchId, branch.id), gte(appointments.startsAt, from), lt(appointments.startsAt, through));
  });
  // Validate dates even for clinics with no configured branches.
  if (!wallTimeToUtc(date, 0, "Asia/Tehran")) throw new AppointmentInputError();
  if (!windows.length) return { appointments: [], branches };
  const rows = await db.select({ id: appointments.id, insurance: appointments.insurance, referenceCode: appointments.referenceCode, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status, timeZone: appointments.timeZone, branchName: clinicBranches.name, practitionerName: clinicPractitioners.displayName, serviceName: services.name, phoneCiphertext: patientIdentities.phoneCiphertext })
    .from(appointments).innerJoin(clinicBranches, and(eq(clinicBranches.id, appointments.branchId), eq(clinicBranches.clinicId, scope.clinicId)))
    .innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, scope.clinicId)))
    .innerJoin(services, and(eq(services.id, appointments.serviceId), eq(services.clinicId, scope.clinicId)))
    .innerJoin(patientIdentities, eq(patientIdentities.id, appointments.patientId))
    .where(and(eq(appointments.clinicId, scope.clinicId), or(...windows), scope.role === "doctor" ? eq(clinicPractitioners.userId, scope.userId) : undefined))
    .orderBy(asc(appointments.startsAt), asc(appointments.id));
  return { appointments: rows.map(({ phoneCiphertext, ...row }) => ({ ...row, phone: phoneCiphertext?decryptPatientPhone(phoneCiphertext):"", actions: allowedStaffAppointmentActions(row.status, scope.role) })), branches };
}

export async function transitionStaffAppointment(scope: AuthorizedClinicScope, input: { appointmentId: string; status: string; expectedStatus: string; reason?: unknown }) {
  if (!isUuid(input.appointmentId)) throw new AppointmentInputError();
  if (input.status === "completed" && scope.role !== "doctor") throw new AuthorizationError();
  if (input.status === "cancelled_by_clinic" && (typeof input.reason !== "string" || !Object.hasOwn(clinicCancellationReasons, input.reason))) throw new AppointmentInputError();
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, staffAppointmentRoles, tx, true);
    const [current] = await tx.select({ id: appointments.id, status: appointments.status }).from(appointments)
      .innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, scope.clinicId)))
      .where(and(eq(appointments.id, input.appointmentId), eq(appointments.clinicId, scope.clinicId), scope.role === "doctor" ? eq(clinicPractitioners.userId, scope.userId) : undefined)).for("update").limit(1);
    if (!current) throw new AuthorizationError();
    if (current.status !== input.expectedStatus || !allowedStaffAppointmentActions(current.status, scope.role).includes(input.status)) throw new AppointmentTransitionError();
    const status = input.status as typeof appointments.$inferSelect.status;
    await tx.update(appointments).set({ status }).where(and(eq(appointments.id, current.id), eq(appointments.clinicId, scope.clinicId), eq(appointments.status, current.status)));
    await tx.insert(appointmentStatusHistory).values({ appointmentId: current.id, fromStatus: current.status, toStatus: status, actorUserId: scope.userId });
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "appointment.status_changed", targetType: "appointment", targetId: current.id, metadata: { fromStatus: current.status, toStatus: status, ...(status === "cancelled_by_clinic" ? { reason: input.reason as string } : {}) } });
    return { id: current.id, status };
  });
}
