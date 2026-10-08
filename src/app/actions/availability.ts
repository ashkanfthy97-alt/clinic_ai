"use server";

import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { appointments, doctorScheduleSettings, doctorTimeOff, doctorWeeklyAbsences, doctorWorkingDays, users } from "@/db/schema";
import { validateDoctorSchedule, type DoctorScheduleInput } from "@/lib/availability-validation";
import { clinicDayRange, parseClinicDateTimeLocal, toClinicDateTimeLocal } from "@/lib/clinic-time";
import { getAvailableSlotsForDoctor } from "@/lib/queries/availability";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";

export type AvailabilityActionState = { error?: string; success?: string };

export type SlotResult = { ok: true; slots: { startAt: string; endAt: string; label: string }[] } | { ok: false; error: string };

export async function listAvailableSlots(dentistIdValue: number, dateValue: string): Promise<SlotResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: t.appointment.errors.noSession };
  if (session.role !== "receptionist" && session.role !== "doctor") return { ok: false, error: t.appointment.errors.forbidden };
  const dentistId = Number(dentistIdValue);
  if (!Number.isSafeInteger(dentistId) || dentistId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return { ok: false, error: t.appointment.errors.invalid };
  }
  if (session.role === "doctor" && dentistId !== session.userId) {
    return { ok: false, error: t.appointment.errors.forbidden };
  }
  const start = parseClinicDateTimeLocal(`${dateValue}T00:00`);
  if (!start) return { ok: false, error: t.appointment.errors.invalid };
  const { start: dayStart, end: dayEnd } = clinicDayRange(start);
  const slots = await getAvailableSlotsForDoctor(dentistId, dayStart, dayEnd, session.clinicId);
  return { ok: true, slots: slots.map((slot) => ({
    startAt: toClinicDateTimeLocal(slot.startAt),
    endAt: toClinicDateTimeLocal(slot.endAt),
    label: new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(slot.startAt),
  })) };
}

export async function saveDoctorSchedule(_previous: AvailabilityActionState, formData: FormData): Promise<AvailabilityActionState> {
  const session = await getSession();
  if (!session) return { error: t.appointment.errors.noSession };
  if (session.role !== "doctor") return { error: t.availability.errors.forbidden };

  let input: DoctorScheduleInput;
  try {
    input = JSON.parse(String(formData.get("schedule") ?? "")) as DoctorScheduleInput;
  } catch {
    return { error: t.availability.errors.invalid };
  }
  if (!input || typeof input !== "object" || !Array.isArray(input.workingDays) ||
    !Array.isArray(input.weeklyAbsences) || !Array.isArray(input.timeOff)) {
    return { error: t.availability.errors.invalid };
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [doctor] = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.id, session.userId), eq(users.role, "doctor"), eq(users.isActive, true)))
        .for("update").limit(1);
      if (!doctor) return "invalid" as const;

      const current = await tx.select({ startAt: appointments.startAt, endAt: appointments.endAt })
        .from(appointments)
        .where(and(eq(appointments.dentistId, doctor.id), eq(appointments.clinicId, session.clinicId), inArray(appointments.status, ["scheduled", "confirmed"]),
          isNull(appointments.deletedAt), gt(appointments.endAt, new Date())));
      const validation = validateDoctorSchedule({ ...input, activeAppointments: current });
      if (!validation.ok) return validation.error === "time_off_conflict" ? "conflict" as const : "invalid" as const;

      const now = new Date();
      await tx.insert(doctorScheduleSettings).values({ clinicId: session.clinicId, doctorId: doctor.id, defaultStartTime: "10:00", slotDurationMinutes: validation.schedule.slotDurationMinutes, updatedAt: now })
        .onConflictDoUpdate({ target: [doctorScheduleSettings.doctorId, doctorScheduleSettings.clinicId], set: { slotDurationMinutes: validation.schedule.slotDurationMinutes, updatedAt: now } });
      await tx.delete(doctorWorkingDays).where(and(eq(doctorWorkingDays.doctorId, doctor.id), eq(doctorWorkingDays.clinicId, session.clinicId)));
      await tx.delete(doctorWeeklyAbsences).where(and(eq(doctorWeeklyAbsences.doctorId, doctor.id), eq(doctorWeeklyAbsences.clinicId, session.clinicId)));
      await tx.delete(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, doctor.id), eq(doctorTimeOff.clinicId, session.clinicId)));
      if (validation.schedule.workingDays.length) {
        await tx.insert(doctorWorkingDays).values(validation.schedule.workingDays.map((day) => ({ clinicId: session.clinicId, doctorId: doctor.id, ...day })));
      }
      if (validation.schedule.weeklyAbsences.length) {
        await tx.insert(doctorWeeklyAbsences).values(validation.schedule.weeklyAbsences.map((absence) => ({ clinicId: session.clinicId, doctorId: doctor.id, ...absence })));
      }
      if (validation.schedule.timeOff.length) {
        await tx.insert(doctorTimeOff).values(validation.schedule.timeOff.map((period) => ({
          clinicId: session.clinicId, doctorId: doctor.id, startsAt: new Date(period.startsAt), endsAt: new Date(period.endsAt),
        })));
      }
      return "saved" as const;
    });
    if (outcome === "conflict") return { error: t.availability.errors.conflict };
    if (outcome !== "saved") return { error: t.availability.errors.invalid };
    revalidatePath("/availability");
    revalidatePath("/appointments");
    return { success: t.availability.saved };
  } catch {
    return { error: t.availability.errors.failed };
  }
}
