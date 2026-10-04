"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { createAppointment } from "@/app/actions/appointments";
import { listAvailableSlots } from "@/app/actions/availability";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { showToast } from "@/components/ui/toast";
import { toClinicDateTimeLocal } from "@/lib/clinic-time";
import { t } from "@/lib/i18n";
import type { AppointmentOptions } from "@/lib/queries/dashboard";

type RebookAppointment = {
  id: number;
  patientId: number;
  dentistId: number;
  startAt: Date;
  endAt: Date;
  reason: string | null;
  patient: { firstName: string; lastName: string; code: string };
};

type Props = {
  open: boolean;
  onClose: () => void;
  options: AppointmentOptions;
  rebookAppointment?: RebookAppointment;
};

function defaultWindow(appointment: RebookAppointment | undefined, now: Date) {
  const currentMs = now.getTime();
  const start = new Date(currentMs + 60 * 60 * 1000);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
  const initialStart = appointment && appointment.startAt.getTime() > currentMs ? appointment.startAt : start;
  return { date: toClinicDateTimeLocal(initialStart).slice(0, 10) };
}

export function AppointmentDialog({
  open,
  onClose,
  options,
  rebookAppointment,
}: Props) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selectedDentist, setSelectedDentist] = useState(String(rebookAppointment?.dentistId ?? ""));
  const [selectedDate, setSelectedDate] = useState(defaultWindow(rebookAppointment, options.now).date);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [slots, setSlots] = useState<{ startAt: string; endAt: string; label: string }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const isRebook = Boolean(rebookAppointment);
  const noOptions = options.patients.length === 0 || options.dentists.length === 0;

  async function findSlots() {
    if (!selectedDentist || !selectedDate) return;
    setLoadingSlots(true);
    try {
      const result = await listAvailableSlots(Number(selectedDentist), selectedDate);
      if (!result.ok) {
        setError(result.error);
        setSlots([]);
        setSelectedSlot("");
      } else {
        setError(null);
        setSlots(result.slots);
        setSelectedSlot((previous) => result.slots.some((slot) => slot.startAt === previous) ? previous : result.slots[0]?.startAt ?? "");
      }
    } catch {
      setError(t.toast.error);
    } finally {
      setLoadingSlots(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    startTransition(async () => {
      const result = await createAppointment(
        new FormData(form),
        rebookAppointment?.id,
      );
      if (!result.ok) {
        setError(result.error);
        showToast.error(result.error);
        return;
      }
      showToast.success(isRebook ? t.toast.appointmentRebooked : t.toast.appointmentCreated);
      router.refresh();
      onClose();
    });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isRebook ? t.actions.rebook : t.actions.newAppointment}
      description={isRebook ? t.appointment.rebookDescription : t.appointment.bookingDescription}
      className="max-h-[90dvh] overflow-y-auto"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            {t.actions.cancel}
          </Button>
          <Button type="submit" form={`${id}-form`} disabled={pending || noOptions || loadingSlots || !selectedSlot}>
            {pending ? t.login.submitting : t.actions.bookAppointment}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        key={`${isRebook ? rebookAppointment?.id : "new"}-${open}`}
        onSubmit={submit}
        className="space-y-4"
      >
        {isRebook ? (
          <div>
            <Label>{t.appointment.patient}</Label>
            <p className="mt-1 text-[15px] font-medium text-ink">
              {rebookAppointment?.patient.firstName} {rebookAppointment?.patient.lastName}
              <span className="ms-2 text-meta text-faint latin">{rebookAppointment?.patient.code}</span>
            </p>
            <input type="hidden" name="patientId" value={rebookAppointment?.patientId} />
          </div>
        ) : (
          <div>
            <Label htmlFor={`${id}-patient`}>{t.appointment.patient}</Label>
            <Select
              id={`${id}-patient`}
              name="patientId"
              required
              defaultValue=""
              disabled={noOptions || pending}
            >
              <option value="" disabled>{t.appointment.choosePatient}</option>
              {options.patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.firstName} {patient.lastName} · {patient.code}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div>
          <Label htmlFor={`${id}-dentist`}>{t.appointment.dentist}</Label>
          <Select
            id={`${id}-dentist`}
            name="dentistId"
            required
            value={selectedDentist}
            onChange={(event) => { setSelectedDentist(event.target.value); setSlots([]); setSelectedSlot(""); }}
            disabled={noOptions || pending}
          >
            <option value="" disabled>{t.appointment.chooseDentist}</option>
            {options.dentists.map((dentist) => (
              <option key={dentist.id} value={dentist.id}>{dentist.fullName}</option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-date`}>{t.appointment.date}</Label>
            <Input
              id={`${id}-date`}
              name="appointmentDate"
              type="date"
              dir="ltr"
              className="nums text-start"
              required
              value={selectedDate}
              onChange={(event) => { setSelectedDate(event.target.value); setSlots([]); setSelectedSlot(""); }}
              disabled={pending}
            />
          </div>
          <div>
            <Label htmlFor={`${id}-slot`}>{t.appointment.availableTime}</Label>
            <Button type="button" variant="secondary" size="sm" className="mb-2 w-full" onClick={findSlots} disabled={pending || loadingSlots || !selectedDentist || !selectedDate}>{loadingSlots ? t.appointment.loadingSlots : t.appointment.findAvailableSlots}</Button>
            <Select id={`${id}-slot`} name="slotStart" value={selectedSlot} onChange={(event) => setSelectedSlot(event.target.value)} required disabled={pending || loadingSlots || !slots.length}>
              <option value="" disabled>{loadingSlots ? t.appointment.loadingSlots : t.appointment.noAvailableSlots}</option>
              {slots.map((slot) => <option key={slot.startAt} value={slot.startAt}>{slot.label}</option>)}
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor={`${id}-reason`}>{t.appointment.reason}</Label>
          <Input
            id={`${id}-reason`}
            name="reason"
            maxLength={255}
            defaultValue={rebookAppointment?.reason ?? ""}
            placeholder={t.appointment.reasonPlaceholder}
            disabled={pending}
          />
        </div>
        <FieldError message={error} />
        {noOptions ? (
          <p role="status" className="text-meta text-warning">
            {options.patients.length === 0 ? t.appointment.noPatients : t.appointment.noDentists}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
