import { and, eq, gte, inArray, isNull, lt } from "drizzle-orm";

import { db } from "@/db";
import { appointments, doctorScheduleSettings, doctorTimeOff, doctorWeeklyAbsences, doctorWorkingDays, users } from "@/db/schema";
import { clinicDayRange, clinicWeekDays, parseClinicDateTimeLocal, toClinicDateTimeLocal } from "@/lib/clinic-time";
import { generateAvailableSlots, type TimeRange } from "@/lib/availability";

export async function getDoctorSchedule(doctorId: number) {
  const [settingsRows, workingDays, weeklyAbsences, timeOff] = await Promise.all([
    db.select().from(doctorScheduleSettings).where(eq(doctorScheduleSettings.doctorId, doctorId)).limit(1),
    db.select().from(doctorWorkingDays).where(eq(doctorWorkingDays.doctorId, doctorId)).orderBy(doctorWorkingDays.dayOfWeek),
    db.select().from(doctorWeeklyAbsences).where(eq(doctorWeeklyAbsences.doctorId, doctorId)).orderBy(doctorWeeklyAbsences.dayOfWeek, doctorWeeklyAbsences.startTime),
    db.select().from(doctorTimeOff).where(eq(doctorTimeOff.doctorId, doctorId)).orderBy(doctorTimeOff.startsAt),
  ]);
  return {
    slotDurationMinutes: settingsRows[0]?.slotDurationMinutes ?? 90,
    defaultStartTime: settingsRows[0]?.defaultStartTime ?? "10:00",
    workingDays: workingDays.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
    weeklyAbsences: weeklyAbsences.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
    timeOff: timeOff.map(({ id, startsAt, endsAt, reason }) => ({ id, startsAt: toClinicDateTimeLocal(startsAt), endsAt: toClinicDateTimeLocal(endsAt), reason: reason ?? "" })),
  };
}

const weekdayInTehran = (date: Date) => (new Date(toClinicDateTimeLocal(date).slice(0, 10) + "T00:00:00Z").getUTCDay() + 1) % 7;
const localDayKey = (date: Date) => toClinicDateTimeLocal(date).slice(0, 10);

export async function getAvailableSlotsForDoctor(doctorId: number, from: Date, to: Date) {
  if (to <= from) return [];
  const [doctor, schedule, absences, timeOff, bookings, settings] = await Promise.all([
    db.select({ id: users.id }).from(users).where(and(eq(users.id, doctorId), eq(users.role, "doctor"), eq(users.isActive, true))).limit(1),
    db.select().from(doctorWorkingDays).where(eq(doctorWorkingDays.doctorId, doctorId)),
    db.select().from(doctorWeeklyAbsences).where(eq(doctorWeeklyAbsences.doctorId, doctorId)),
    db.select({ startsAt: doctorTimeOff.startsAt, endsAt: doctorTimeOff.endsAt })
      .from(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, doctorId), lt(doctorTimeOff.startsAt, to), gte(doctorTimeOff.endsAt, from))),
    db.select({ startAt: appointments.startAt, endAt: appointments.endAt })
      .from(appointments).where(and(eq(appointments.dentistId, doctorId), inArray(appointments.status, ["scheduled", "confirmed"]), isNull(appointments.deletedAt), lt(appointments.startAt, to), gte(appointments.endAt, from))),
    db.select({ duration: doctorScheduleSettings.slotDurationMinutes }).from(doctorScheduleSettings)
      .where(eq(doctorScheduleSettings.doctorId, doctorId)).limit(1),
  ]);
  if (!doctor.length) return [];
  const scheduleByDay = new Map(schedule.map((day) => [day.dayOfWeek, day]));
  const available: TimeRange[] = [];
  const durationMinutes = settings[0]?.duration ?? 90;
  const now = new Date();
  for (const day of clinicWeekDays(from)) {
    const { start: dayStart, end: dayEnd } = clinicDayRange(day);
    if (dayEnd <= from || dayStart >= to) continue;
    const key = localDayKey(day);
    const work = scheduleByDay.get(weekdayInTehran(day));
    if (!work) continue;
    const workStart = parseClinicDateTimeLocal(`${key}T${work.startTime.slice(0, 5)}`);
    const workEnd = parseClinicDateTimeLocal(`${key}T${work.endTime.slice(0, 5)}`);
    if (!workStart || !workEnd) continue;
    const datedAbsences = absences.filter((absence) => absence.dayOfWeek === work.dayOfWeek).flatMap((absence) => {
      const startAt = parseClinicDateTimeLocal(`${key}T${absence.startTime.slice(0, 5)}`);
      const endAt = parseClinicDateTimeLocal(`${key}T${absence.endTime.slice(0, 5)}`);
      return startAt && endAt ? [{ startAt, endAt }] : [];
    });
    const dayTimeOff = timeOff.filter((period) => period.startsAt < dayEnd && period.endsAt > dayStart).map((period) => ({
      startAt: period.startsAt < dayStart ? dayStart : period.startsAt,
      endAt: period.endsAt > dayEnd ? dayEnd : period.endsAt,
    }));
    const dayBookings = bookings.filter((booking) => booking.startAt < dayEnd && booking.endAt > dayStart);
    available.push(...generateAvailableSlots({
      workWindows: [{ startAt: workStart, endAt: workEnd }],
      unavailable: [...datedAbsences, ...dayTimeOff],
      booked: dayBookings,
      durationMinutes,
      now,
    }));
  }
  return available.filter((slot) => slot.startAt >= from && slot.endAt <= to);
}
