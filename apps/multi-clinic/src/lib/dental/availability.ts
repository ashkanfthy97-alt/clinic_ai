import "server-only";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, auditEvents, clinicBranches, clinicPractitioners, practitionerBranches, scheduleExceptions, servicePractitioners, services, weeklySchedules } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import { validateDoctorSchedule, type DoctorScheduleInput } from "./availability-validation";
import { toClinicDateTimeLocal } from "./time";
const leaveReason = "غیبت ثبت‌شده از برنامهٔ پزشک";
const time = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const minutes = (value: string) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };
export async function doctorScheduleCatalog(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, ["doctor"]);
  const targets = await db.select({ practitionerId: clinicPractitioners.id, displayName: clinicPractitioners.displayName, branchId: clinicBranches.id, branchName: clinicBranches.name }).from(clinicPractitioners).innerJoin(practitionerBranches, and(eq(practitionerBranches.practitionerId, clinicPractitioners.id), eq(practitionerBranches.clinicId, clinicPractitioners.clinicId))).innerJoin(clinicBranches, and(eq(clinicBranches.id, practitionerBranches.branchId), eq(clinicBranches.clinicId, clinicPractitioners.clinicId))).where(and(eq(clinicPractitioners.clinicId, scope.clinicId), eq(clinicPractitioners.userId, scope.userId), eq(clinicPractitioners.active, true), eq(clinicBranches.active, true), eq(clinicBranches.timeZone, "Asia/Tehran")));
  return targets;
}
export async function getDoctorSchedule(scope: AuthorizedClinicScope, branchId: string, practitionerId: string) {
  if (!(await doctorScheduleCatalog(scope)).some((target) => target.branchId === branchId && target.practitionerId === practitionerId)) throw new AuthorizationError();
  const rows = await db.select().from(weeklySchedules).where(and(eq(weeklySchedules.clinicId, scope.clinicId), eq(weeklySchedules.branchId, branchId), eq(weeklySchedules.practitionerId, practitionerId))).orderBy(asc(weeklySchedules.startMinute));
  const periods = await db.select().from(scheduleExceptions).where(and(eq(scheduleExceptions.clinicId, scope.clinicId), eq(scheduleExceptions.branchId, branchId), eq(scheduleExceptions.practitionerId, practitionerId), eq(scheduleExceptions.reason, leaveReason)));
  const serviceRows = await db.select({ duration: services.durationMinutes }).from(services).innerJoin(servicePractitioners, and(eq(servicePractitioners.serviceId, services.id), eq(servicePractitioners.clinicId, services.clinicId))).where(and(eq(services.clinicId, scope.clinicId), eq(servicePractitioners.practitionerId, practitionerId))).limit(1);
  const workingDays: DoctorScheduleInput["workingDays"] = [], weeklyAbsences: DoctorScheduleInput["weeklyAbsences"] = [];
  for (let day = 0; day < 7; day++) {
    const segments = rows.filter((row) => row.weekday === (day + 6) % 7);
    if (!segments.length) continue;
    if (segments.some((row) => row.endMinute > 1439)) throw new Error("Overnight schedules use the operations editor");
    workingDays.push({ dayOfWeek: day, startTime: time(segments[0].startMinute), endTime: time(segments.at(-1)!.endMinute) });
    for (let index = 0; index < segments.length - 1; index++) if (segments[index].endMinute < segments[index + 1].startMinute) weeklyAbsences.push({ dayOfWeek: day, startTime: time(segments[index].endMinute), endTime: time(segments[index + 1].startMinute) });
  }
  return { slotDurationMinutes: serviceRows[0]?.duration ?? 90, workingDays, weeklyAbsences, timeOff: periods.map((period) => ({ startsAt: toClinicDateTimeLocal(period.from), endsAt: toClinicDateTimeLocal(period.through) })) };
}
export async function saveDoctorSchedule(scope: AuthorizedClinicScope, branchId: string, practitionerId: string, input: DoctorScheduleInput) {
  if (!input || !Array.isArray(input.workingDays) || !Array.isArray(input.weeklyAbsences) || !Array.isArray(input.timeOff) || input.workingDays.length > 7 || input.weeklyAbsences.length > 28 || input.timeOff.length > 100) throw new Error("Invalid schedule");
  return db.transaction(async (tx) => {
    await assertClinicScope(scope, ["doctor"], tx, true);
    const [target] = await tx.select({ id: clinicPractitioners.id }).from(clinicPractitioners).innerJoin(practitionerBranches, and(eq(practitionerBranches.practitionerId, clinicPractitioners.id), eq(practitionerBranches.clinicId, clinicPractitioners.clinicId))).innerJoin(clinicBranches, and(eq(clinicBranches.id, practitionerBranches.branchId), eq(clinicBranches.clinicId, clinicPractitioners.clinicId))).where(and(eq(clinicPractitioners.id, practitionerId), eq(clinicPractitioners.clinicId, scope.clinicId), eq(clinicPractitioners.userId, scope.userId), eq(clinicPractitioners.active, true), eq(clinicBranches.id, branchId), eq(clinicBranches.active, true), eq(clinicBranches.timeZone, "Asia/Tehran"))).for("update", { of: clinicPractitioners }).limit(1);
    if (!target) throw new AuthorizationError();
    const active = await tx.select({ startAt: appointments.startsAt, endAt: appointments.endsAt }).from(appointments).where(and(eq(appointments.clinicId, scope.clinicId), eq(appointments.branchId, branchId), eq(appointments.practitionerId, practitionerId), gte(appointments.startsAt, new Date()), inArray(appointments.status, ["pending_confirmation", "confirmed", "arrived"])));
    const validated = validateDoctorSchedule({ ...input, activeAppointments: active });
    if (!validated.ok) throw new Error(validated.error === "time_off_conflict" ? "Schedule conflicts with booked appointments" : "Invalid schedule");
    const segments = validated.schedule.workingDays.flatMap((day) => {
      let remaining = [{ start: minutes(day.startTime), end: minutes(day.endTime) }];
      for (const absence of input.weeklyAbsences.filter((absence) => absence.dayOfWeek === day.dayOfWeek)) remaining = remaining.flatMap((row) => { const start = minutes(absence.startTime), end = minutes(absence.endTime); return end <= row.start || start >= row.end ? [row] : [...(start > row.start ? [{ start: row.start, end: start }] : []), ...(end < row.end ? [{ start: end, end: row.end }] : [])]; });
      return remaining.map((row) => ({ clinicId: scope.clinicId, branchId, practitionerId, weekday: (day.dayOfWeek + 6) % 7, startMinute: row.start, endMinute: row.end }));
    });
    await tx.delete(weeklySchedules).where(and(eq(weeklySchedules.clinicId, scope.clinicId), eq(weeklySchedules.branchId, branchId), eq(weeklySchedules.practitionerId, practitionerId)));
    if (segments.length) await tx.insert(weeklySchedules).values(segments);
    await tx.delete(scheduleExceptions).where(and(eq(scheduleExceptions.clinicId, scope.clinicId), eq(scheduleExceptions.branchId, branchId), eq(scheduleExceptions.practitionerId, practitionerId), eq(scheduleExceptions.reason, leaveReason)));
    if (validated.schedule.timeOff.length) await tx.insert(scheduleExceptions).values(validated.schedule.timeOff.map((period) => ({ clinicId: scope.clinicId, branchId, practitionerId, kind: "leave", from: new Date(period.startsAt), through: new Date(period.endsAt), reason: leaveReason, createdByUserId: scope.userId })));
    await tx.insert(auditEvents).values({ actorUserId: scope.userId, clinicId: scope.clinicId, action: "doctor.availability.saved", targetType: "practitioner", targetId: practitionerId, metadata: {} });
    // Duration belongs to each service in the multi-clinic model. Keep existing service duration settings.
    return { ok: true };
  });
}
