"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  cancelAppointment,
  checkInAppointment,
  confirmAppointment,
  markAppointmentNoShow,
} from "@/app/actions/appointments";
import { AppointmentDialog } from "@/components/domain/appointment-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { showToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import type { AppointmentOptions, getReceptionistDashboardData } from "@/lib/queries/dashboard";

type DashboardAppointment = Awaited<ReturnType<typeof getReceptionistDashboardData>>["today"][number];

function ConfirmAction({ id }: { id: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await confirmAppointment(id);
      if (!result.ok) {
        showToast.error(result.error);
        return;
      }
      showToast.success(t.toast.confirmed);
      router.refresh();
    });
  }

  return (
    <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={confirm}>
      {pending ? t.login.submitting : t.actions.confirm}
    </Button>
  );
}

function CheckInAction({ appointment }: { appointment: DashboardAppointment }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function checkIn() {
    startTransition(async () => {
      const result = await checkInAppointment(appointment.id);
      if (!result.ok) {
        showToast.error(result.error);
        return;
      }
      showToast.success(result.alreadyDone ? t.toast.checkInAlreadyDone : t.toast.checkedIn);
      router.refresh();
    });
  }

  if (appointment.checkedIn) {
    return <Badge variant="success" dot="bg-success">{t.actions.present}</Badge>;
  }

  return (
    <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={checkIn}>
      {pending ? t.login.submitting : t.actions.markPresent}
    </Button>
  );
}

function ConsequenceAction({
  appointment,
  kind,
}: {
  appointment: DashboardAppointment;
  kind: "cancel" | "no-show";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const isCancel = kind === "cancel";

  function apply() {
    startTransition(async () => {
      const result = isCancel
        ? await cancelAppointment(appointment.id)
        : await markAppointmentNoShow(appointment.id);
      if (!result.ok) {
        showToast.error(result.error);
        return;
      }
      showToast.success(isCancel ? t.toast.cancelled : t.toast.noShow);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        disabled={pending}
        className="text-danger hover:bg-danger-tint"
      >
        {isCancel ? t.actions.cancel : t.actions.noShow}
      </Button>
      <Dialog
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={isCancel ? t.confirmDialog.cancelTitle : t.confirmDialog.noShowTitle}
        description={isCancel ? t.confirmDialog.cancelDescription : t.confirmDialog.noShowDescription}
        footer={
          <>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              {t.a11y.close}
            </Button>
            <Button type="button" variant="danger" disabled={pending} onClick={apply}>
              {pending ? t.login.submitting : isCancel ? t.actions.cancel : t.actions.noShow}
            </Button>
          </>
        }
      />
    </>
  );
}

export function AppointmentRowActions({
  appointment,
  options,
  now,
}: {
  appointment: DashboardAppointment;
  options: AppointmentOptions;
  now: Date;
}) {
  const [rebookOpen, setRebookOpen] = useState(false);
  const [hasStarted, setHasStarted] = useState(appointment.startAt.getTime() <= now.getTime());

  useEffect(() => {
    if (hasStarted) return;
    const delay = Math.max(0, appointment.startAt.getTime() - Date.now());
    const timer = setTimeout(() => setHasStarted(true), delay);
    return () => clearTimeout(timer);
  }, [appointment.startAt, hasStarted]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {appointment.status === "scheduled" && !hasStarted ? <ConfirmAction id={appointment.id} /> : null}
      <CheckInAction appointment={appointment} />
      {!appointment.checkedIn ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setRebookOpen(true)}>
          {t.actions.rebook}
        </Button>
      ) : null}
      {!appointment.checkedIn ? (
        <>
          <ConsequenceAction appointment={appointment} kind="cancel" />
          {hasStarted ? <ConsequenceAction appointment={appointment} kind="no-show" /> : null}
        </>
      ) : null}
      <AppointmentDialog
        open={rebookOpen}
        onClose={() => setRebookOpen(false)}
        options={options}
        rebookAppointment={appointment}
      />
    </div>
  );
}

export function ConfirmAppointmentButton({ id }: { id: number }) {
  return <ConfirmAction id={id} />;
}
