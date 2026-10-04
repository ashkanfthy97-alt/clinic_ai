"use server";

import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  ne,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { appointments, auditLog, patients, users } from "@/db/schema";
import { canApplyAppointmentAction, isValidAppointmentWindow } from "@/lib/appointment-rules";
import { parseClinicDateTimeLocal } from "@/lib/clinic-time";
import { clinicDayRange } from "@/lib/clinic-time";
import { findExactAvailableSlot } from "@/lib/availability";
import { getAvailableSlotsForDoctor } from "@/lib/queries/availability";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import type { AppointmentStatus } from "@/lib/appointment-rules";

export type AppointmentActionResult =
  | { ok: true; appointmentId?: number; alreadyDone?: boolean }
  | { ok: false; error: string };

type AppointmentMutation = "confirm" | "check-in" | "cancel" | "no-show";

const activeStatuses: AppointmentStatus[] = ["scheduled", "confirmed"];

function parseId(value: unknown): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function authorizeReceptionist(): Promise<AppointmentActionResult | null> {
  const session = await getSession();
  if (!session) return { ok: false, error: t.appointment.errors.noSession };
  if (session.role !== "receptionist") {
    return { ok: false, error: t.appointment.errors.forbidden };
  }
  return null;
}

function revalidateAppointments(patientId?: number) {
  revalidatePath("/dashboard");
  revalidatePath("/appointments");
  if (patientId) revalidatePath(`/patients/${patientId}/appointments`);
}

async function changeStatus(
  appointmentId: number,
  action: Exclude<AppointmentMutation, "check-in">,
  reason?: string,
): Promise<AppointmentActionResult> {
  const denied = await authorizeReceptionist();
  if (denied) return denied;
  const id = parseId(appointmentId);
  if (!id) return { ok: false, error: t.appointment.errors.invalid };
  const session = await getSession();
  if (!session) return { ok: false, error: t.appointment.errors.noSession };

  try {
    const outcome = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: appointments.id, patientId: appointments.patientId, status: appointments.status, startAt: appointments.startAt })
        .from(appointments)
        .where(and(eq(appointments.id, id), isNull(appointments.deletedAt)))
        .for("update")
        .limit(1);
      if (!current || !canApplyAppointmentAction(current.status, action)) {
        return { ok: false as const, error: t.appointment.errors.state };
      }
      if (action === "confirm" && current.startAt <= new Date()) {
        return { ok: false as const, error: t.appointment.errors.state };
      }
      if (action === "no-show" && current.startAt > new Date()) {
        return { ok: false as const, error: t.appointment.errors.state };
      }
      if (action !== "confirm") {
        const [existingCheckIn] = await tx
          .select({ id: auditLog.id })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.entity, "appointments"),
              eq(auditLog.entityId, String(id)),
              eq(auditLog.action, "appointment.check-in"),
            ),
          )
          .limit(1);
        if (existingCheckIn) return { ok: false as const, error: t.appointment.errors.state };
      }

      const nextStatus = action === "confirm" ? "confirmed" : action === "cancel" ? "cancelled" : "no_show";
      const now = new Date();
      const [updated] = await tx
        .update(appointments)
        .set({
          status: nextStatus,
          ...(action === "confirm"
            ? {}
            : {
                cancelledAt: now,
                cancellationReason:
                  reason?.trim().slice(0, 500) ||
                  (action === "cancel" ? t.appointment.cancelledByReception : t.appointment.patientNoShow),
              }),
        })
        .where(and(eq(appointments.id, id), eq(appointments.status, current.status)))
        .returning({ id: appointments.id });
      if (!updated) return { ok: false as const, error: t.appointment.errors.state };

      await tx.insert(auditLog).values({
        actorId: session.userId,
        action: `appointment.${action === "no-show" ? "no_show" : action}`,
        entity: "appointments",
        entityId: String(id),
        diff: JSON.stringify({ from: current.status, to: nextStatus }),
      });
      return { ok: true as const, appointmentId: updated.id, patientId: current.patientId };
    });

    if (!outcome.ok) return outcome;
    revalidateAppointments(outcome.patientId);
    return { ok: true, appointmentId: outcome.appointmentId };
  } catch {
    return { ok: false, error: t.toast.error };
  }
}

export async function confirmAppointment(id: number): Promise<AppointmentActionResult> {
  return changeStatus(id, "confirm");
}

export async function cancelAppointment(
  id: number,
  reason?: string,
): Promise<AppointmentActionResult> {
  return changeStatus(id, "cancel", reason);
}

export async function markAppointmentNoShow(id: number): Promise<AppointmentActionResult> {
  return changeStatus(id, "no-show");
}

export async function checkInAppointment(id: number): Promise<AppointmentActionResult> {
  const denied = await authorizeReceptionist();
  if (denied) return denied;
  const appointmentId = parseId(id);
  if (!appointmentId) return { ok: false, error: t.appointment.errors.invalid };
  const session = await getSession();
  if (!session) return { ok: false, error: t.appointment.errors.noSession };

  try {
    const outcome = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: appointments.id, patientId: appointments.patientId, status: appointments.status })
        .from(appointments)
        .where(and(eq(appointments.id, appointmentId), isNull(appointments.deletedAt)))
        .for("update")
        .limit(1);
      if (!current || !canApplyAppointmentAction(current.status, "check-in")) {
        return { ok: false as const, error: t.appointment.errors.state };
      }

      const [existing] = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.entity, "appointments"),
            eq(auditLog.entityId, String(appointmentId)),
            eq(auditLog.action, "appointment.check-in"),
          ),
        )
        .limit(1);
      if (existing) {
        return { ok: true as const, appointmentId, patientId: current.patientId, alreadyDone: true };
      }

      await tx.insert(auditLog).values({
        actorId: session.userId,
            action: "appointment.check-in",
        entity: "appointments",
        entityId: String(appointmentId),
        diff: JSON.stringify({ status: current.status }),
      });
      return { ok: true as const, appointmentId, patientId: current.patientId, alreadyDone: false };
    });

    if (!outcome.ok) return outcome;
    revalidateAppointments(outcome.patientId);
    return { ok: true, appointmentId, alreadyDone: outcome.alreadyDone };
  } catch {
    return { ok: false, error: t.toast.error };
  }
}

export async function createAppointment(
  formData: FormData,
  rebookFromId?: number,
): Promise<AppointmentActionResult> {
  const denied = await authorizeReceptionist();
  if (denied) return denied;
  const session = await getSession();
  if (!session) return { ok: false, error: t.appointment.errors.noSession };

  const patientId = parseId(formData.get("patientId"));
  const dentistId = parseId(formData.get("dentistId"));
  const startAt = parseClinicDateTimeLocal(String(formData.get("slotStart") ?? ""));
  const reason = String(formData.get("reason") ?? "").trim();
  const oldId = rebookFromId === undefined ? null : parseId(rebookFromId);

  if (!patientId || !dentistId || !startAt || reason.length > 255 || (rebookFromId !== undefined && !oldId)) {
    return { ok: false, error: t.appointment.errors.invalid };
  }
  const now = new Date();
  if (startAt <= now) return { ok: false, error: t.appointment.errors.past };

  try {
    const outcome = await db.transaction(async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.status, "active"), isNull(patients.deletedAt)))
        .limit(1);
      if (!patient) return { ok: false as const, error: t.appointment.errors.patient };

      const [dentist] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, dentistId), eq(users.role, "doctor"), eq(users.isActive, true)))
        .limit(1)
        .for("update");
      if (!dentist) return { ok: false as const, error: t.appointment.errors.dentist };

      const { start: dayStart, end: dayEnd } = clinicDayRange(startAt);
      const slots = await getAvailableSlotsForDoctor(dentistId, dayStart, dayEnd);
      const approvedSlot = findExactAvailableSlot(slots, startAt);
      if (!approvedSlot) return { ok: false as const, error: t.appointment.errors.conflict };
      const endAt = approvedSlot.endAt;
      if (!isValidAppointmentWindow(startAt, endAt, new Date())) {
        return { ok: false as const, error: t.appointment.errors.invalid };
      }

      let oldAppointment: { id: number; patientId: number; status: AppointmentStatus } | null = null;
      if (oldId) {
        const [oldRow] = await tx
          .select({ id: appointments.id, patientId: appointments.patientId, status: appointments.status })
          .from(appointments)
          .where(and(eq(appointments.id, oldId), isNull(appointments.deletedAt)))
          .for("update")
          .limit(1);
        if (!oldRow || !canApplyAppointmentAction(oldRow.status, "cancel") || oldRow.patientId !== patientId) {
          return { ok: false as const, error: t.appointment.errors.state };
        }
        const [checkedIn] = await tx
          .select({ id: auditLog.id })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.entity, "appointments"),
              eq(auditLog.entityId, String(oldId)),
              eq(auditLog.action, "appointment.check-in"),
            ),
          )
          .limit(1);
        if (checkedIn) return { ok: false as const, error: t.appointment.errors.checkedIn };
        oldAppointment = oldRow;
      }

      const conflicts = [
        eq(appointments.dentistId, dentistId),
        inArray(appointments.status, activeStatuses),
        isNull(appointments.deletedAt),
        lt(appointments.startAt, endAt),
        gt(appointments.endAt, startAt),
      ];
      if (oldId) conflicts.push(ne(appointments.id, oldId));
      const [conflict] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(and(...conflicts))
        .limit(1);
      if (conflict) return { ok: false as const, error: t.appointment.errors.conflict };

      const [created] = await tx
        .insert(appointments)
        .values({ patientId, dentistId, startAt, endAt, reason: reason || null, status: "scheduled" })
        .returning({ id: appointments.id });

      await tx.insert(auditLog).values({
        actorId: session.userId,
        action: oldAppointment ? "appointment.rebook" : "appointment.create",
        entity: "appointments",
        entityId: String(created.id),
        diff: JSON.stringify({ patientId, dentistId, startAt, endAt, reason: reason || null, rebookFromId: oldId }),
      });

      if (oldAppointment) {
        await tx
          .update(appointments)
          .set({
            status: "cancelled",
            cancelledAt: now,
            cancellationReason: t.appointment.rescheduledReason,
          })
          .where(eq(appointments.id, oldAppointment.id));
        await tx.insert(auditLog).values({
          actorId: session.userId,
          action: "appointment.rescheduled",
          entity: "appointments",
          entityId: String(oldAppointment.id),
          diff: JSON.stringify({ newAppointmentId: created.id }),
        });
      }

      return { ok: true as const, appointmentId: created.id, patientId };
    });

    if (!outcome.ok) return outcome;
    revalidateAppointments(outcome.patientId);
    return { ok: true, appointmentId: outcome.appointmentId };
  } catch {
    return { ok: false, error: t.toast.error };
  }
}
