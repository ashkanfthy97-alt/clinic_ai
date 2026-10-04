import { parseClinicDateTimeLocal, toClinicDateTimeLocal } from "@/lib/clinic-time";

export type WorkingDayInput = { dayOfWeek: number; startTime: string; endTime: string };
export type WeeklyAbsenceInput = { dayOfWeek: number; startTime: string; endTime: string };
export type TimeOffInput = { startsAt: string; endsAt: string };
export type ActiveAppointmentInput = { startAt: string | Date; endAt: string | Date };

export type DoctorScheduleInput = {
  slotDurationMinutes: number;
  workingDays: WorkingDayInput[];
  weeklyAbsences: WeeklyAbsenceInput[];
  timeOff: TimeOffInput[];
  activeAppointments?: ActiveAppointmentInput[];
};

export type ScheduleValidation =
  | { ok: true; schedule: Omit<DoctorScheduleInput, "activeAppointments"> }
  | { ok: false; error: "invalid" | "absence_outside_work" | "time_off_conflict" };

const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function validateDoctorSchedule(input: DoctorScheduleInput): ScheduleValidation {
  if (!Number.isSafeInteger(input.slotDurationMinutes) || input.slotDurationMinutes < 15 || input.slotDurationMinutes > 480) {
    return { ok: false, error: "invalid" };
  }
  const days = new Map<number, WorkingDayInput>();
  for (const day of input.workingDays) {
    if (!Number.isInteger(day.dayOfWeek) || day.dayOfWeek < 0 || day.dayOfWeek > 6 || days.has(day.dayOfWeek) ||
      !validTime(day.startTime) || !validTime(day.endTime) || day.startTime < "10:00" || day.endTime <= day.startTime) {
      return { ok: false, error: "invalid" };
    }
    days.set(day.dayOfWeek, day);
  }
  for (const absence of input.weeklyAbsences) {
    const day = days.get(absence.dayOfWeek);
    if (!day || !validTime(absence.startTime) || !validTime(absence.endTime) ||
      absence.endTime <= absence.startTime || absence.startTime < day.startTime || absence.endTime > day.endTime) {
      return { ok: false, error: "absence_outside_work" };
    }
  }

  const timeOff = [] as TimeOffInput[];
  for (const period of input.timeOff) {
    const start = parseClinicDateTimeLocal(period.startsAt);
    const end = parseClinicDateTimeLocal(period.endsAt);
    if (!start || !end || end <= start) return { ok: false, error: "invalid" };
    if ((input.activeAppointments ?? []).some((appointment) => {
      const appointmentStart = appointment.startAt instanceof Date ? appointment.startAt : new Date(appointment.startAt);
      const appointmentEnd = appointment.endAt instanceof Date ? appointment.endAt : new Date(appointment.endAt);
      return start < appointmentEnd && end > appointmentStart;
    })) return { ok: false, error: "time_off_conflict" };
    timeOff.push({ startsAt: start.toISOString(), endsAt: end.toISOString() });
  }

  for (const appointment of input.activeAppointments ?? []) {
    const start = appointment.startAt instanceof Date ? appointment.startAt : new Date(appointment.startAt);
    const end = appointment.endAt instanceof Date ? appointment.endAt : new Date(appointment.endAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      return { ok: false, error: "invalid" };
    }
    const localStart = toClinicDateTimeLocal(start);
    const localEnd = toClinicDateTimeLocal(end);
    const date = localStart.slice(0, 10);
    if (localEnd.slice(0, 10) !== date) return { ok: false, error: "time_off_conflict" };
    const weekday = (new Date(`${date}T00:00:00.000Z`).getUTCDay() + 1) % 7;
    const day = days.get(weekday);
    const startTime = localStart.slice(11, 16);
    const endTime = localEnd.slice(11, 16);
    if (!day || startTime < day.startTime || endTime > day.endTime ||
      input.weeklyAbsences.some((absence) => absence.dayOfWeek === weekday && startTime < absence.endTime && endTime > absence.startTime) ||
      timeOff.some((period) => start < new Date(period.endsAt) && end > new Date(period.startsAt))) {
      return { ok: false, error: "time_off_conflict" };
    }
  }

  return { ok: true, schedule: { slotDurationMinutes: input.slotDurationMinutes, workingDays: [...days.values()], weeklyAbsences: input.weeklyAbsences, timeOff } };
}
