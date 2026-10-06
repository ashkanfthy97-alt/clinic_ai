import { and, eq } from "drizzle-orm";
import { auditLog } from "@/db/schema";
import { canMutateAppointment, type AppointmentMutation, type AppointmentStatus } from "@/lib/appointment-rules";

type Executor = Pick<typeof import("@/db").db, "select">;
export async function appointmentHasCheckIn(executor: Executor, appointmentId: number): Promise<boolean> {
  const rows = await executor.select({ id: auditLog.id }).from(auditLog).where(and(
    eq(auditLog.entity, "appointments"), eq(auditLog.entityId, String(appointmentId)), eq(auditLog.action, "appointment.check-in"),
  )).limit(1);
  return rows.length > 0;
}
/** Caller holds the appointment row lock when deciding an actual mutation. */
export async function isAppointmentMutationAllowed(executor: Executor, row: { id: number; status: AppointmentStatus; startAt: Date }, action: AppointmentMutation, now = new Date()): Promise<boolean> {
  return canMutateAppointment({ ...row, checkedIn: await appointmentHasCheckIn(executor, row.id) }, action, now);
}
