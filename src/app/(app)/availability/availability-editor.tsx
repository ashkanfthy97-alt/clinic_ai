"use client";

import { useActionState, useState } from "react";

import { saveDoctorSchedule } from "@/app/actions/availability";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { t } from "@/lib/i18n";
import type { DoctorScheduleInput } from "@/lib/availability-validation";

type Schedule = DoctorScheduleInput & { defaultStartTime: string; timeOff: (DoctorScheduleInput["timeOff"][number] & { id?: number; reason?: string })[] };

export function AvailabilityEditor({ initialSchedule }: { initialSchedule: Schedule }) {
  const [state, action, pending] = useActionState(saveDoctorSchedule, {});
  const [duration, setDuration] = useState(initialSchedule.slotDurationMinutes);
  const [workingDays, setWorkingDays] = useState(initialSchedule.workingDays);
  const [weeklyAbsences, setWeeklyAbsences] = useState(initialSchedule.weeklyAbsences.map((item) => ({ ...item, key: crypto.randomUUID() })));
  const [timeOff, setTimeOff] = useState(initialSchedule.timeOff.map(({ startsAt, endsAt }) => ({ startsAt, endsAt, key: crypto.randomUUID() })));

  function toggleDay(dayOfWeek: number, enabled: boolean) {
    setWorkingDays((days) => enabled
      ? [...days, { dayOfWeek, startTime: "10:00", endTime: "18:00" }].sort((a, b) => a.dayOfWeek - b.dayOfWeek)
      : days.filter((day) => day.dayOfWeek !== dayOfWeek));
    if (!enabled) setWeeklyAbsences((rows) => rows.filter((row) => row.dayOfWeek !== dayOfWeek));
  }

  const serialized = JSON.stringify({
    slotDurationMinutes: duration,
    workingDays,
    weeklyAbsences: weeklyAbsences.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
    timeOff: timeOff.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
  });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="schedule" value={serialized} />
      <Card>
        <CardHeader><CardTitle>{t.availability.duration}</CardTitle></CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="slot-duration">{t.availability.duration}</Label>
            <Select id="slot-duration" value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
              {[30, 45, 60, 75, 90, 105, 120, 150, 180].map((minutes) => <option key={minutes} value={minutes}>{minutes} دقیقه</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="default-start">{t.availability.defaultStart}</Label>
            <Input id="default-start" value="10:00" readOnly dir="ltr" className="text-start" />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.availability.working}</CardTitle></CardHeader>
        <CardBody className="space-y-4">
          {t.availability.days.map((label, dayOfWeek) => {
            const day = workingDays.find((item) => item.dayOfWeek === dayOfWeek);
            const breaks = weeklyAbsences.filter((item) => item.dayOfWeek === dayOfWeek);
            return (
              <fieldset key={dayOfWeek} className="rounded-xl border border-hairline p-4">
                <legend className="px-1 text-[15px] font-semibold text-ink">{label}</legend>
                <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                  <input type="checkbox" checked={Boolean(day)} onChange={(event) => toggleDay(dayOfWeek, event.target.checked)} className="size-4 accent-primary" />
                  {day ? t.availability.working : t.availability.dayOff}
                </label>
                {day ? (
                  <div className="mt-3 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label htmlFor={`start-${dayOfWeek}`}>{t.availability.start}</Label><Input id={`start-${dayOfWeek}`} type="time" min="10:00" value={day.startTime} onChange={(event) => setWorkingDays((rows) => rows.map((row) => row.dayOfWeek === dayOfWeek ? { ...row, startTime: event.target.value } : row))} dir="ltr" required /></div>
                      <div className="space-y-1.5"><Label htmlFor={`end-${dayOfWeek}`}>{t.availability.end}</Label><Input id={`end-${dayOfWeek}`} type="time" value={day.endTime} onChange={(event) => setWorkingDays((rows) => rows.map((row) => row.dayOfWeek === dayOfWeek ? { ...row, endTime: event.target.value } : row))} dir="ltr" required /></div>
                    </div>
                    {breaks.map((absence, index) => (
                      <div key={absence.key} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                        <div className="space-y-1.5"><Label htmlFor={`absence-start-${absence.key}`}>{t.availability.absence} {index + 1} — {t.availability.start}</Label><Input id={`absence-start-${absence.key}`} type="time" value={absence.startTime} onChange={(event) => setWeeklyAbsences((rows) => rows.map((row) => row.key === absence.key ? { ...row, startTime: event.target.value } : row))} dir="ltr" required /></div>
                        <div className="space-y-1.5"><Label htmlFor={`absence-end-${absence.key}`}>{t.availability.end}</Label><Input id={`absence-end-${absence.key}`} type="time" value={absence.endTime} onChange={(event) => setWeeklyAbsences((rows) => rows.map((row) => row.key === absence.key ? { ...row, endTime: event.target.value } : row))} dir="ltr" required /></div>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setWeeklyAbsences((rows) => rows.filter((row) => row.key !== absence.key))}>{t.availability.remove}</Button>
                      </div>
                    ))}
                    <Button type="button" variant="secondary" size="sm" onClick={() => setWeeklyAbsences((rows) => [...rows, { key: crypto.randomUUID(), dayOfWeek, startTime: "13:00", endTime: "14:00" }])}>{t.availability.addAbsence}</Button>
                  </div>
                ) : null}
              </fieldset>
            );
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.availability.dateOff}</CardTitle></CardHeader>
        <CardBody className="space-y-3">
          {timeOff.map((period) => (
            <div key={period.key} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div className="space-y-1.5"><Label htmlFor={`timeoff-start-${period.key}`}>{t.availability.start}</Label><Input id={`timeoff-start-${period.key}`} type="datetime-local" value={period.startsAt} onChange={(event) => setTimeOff((rows) => rows.map((row) => row.key === period.key ? { ...row, startsAt: event.target.value } : row))} required /></div>
              <div className="space-y-1.5"><Label htmlFor={`timeoff-end-${period.key}`}>{t.availability.end}</Label><Input id={`timeoff-end-${period.key}`} type="datetime-local" value={period.endsAt} onChange={(event) => setTimeOff((rows) => rows.map((row) => row.key === period.key ? { ...row, endsAt: event.target.value } : row))} required /></div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setTimeOff((rows) => rows.filter((row) => row.key !== period.key))}>{t.availability.remove}</Button>
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => setTimeOff((rows) => [...rows, { key: crypto.randomUUID(), startsAt: "", endsAt: "" }])}>{t.availability.addDateOff}</Button>
        </CardBody>
      </Card>

      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      {state.success ? <p role="status" className="text-[14px] text-primary">{state.success}</p> : null}
      <Button type="submit" size="lg" disabled={pending}>{pending ? t.availability.saving : t.availability.save}</Button>
    </form>
  );
}
