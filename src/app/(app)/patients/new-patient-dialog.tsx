"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ComponentProps, type FormEvent } from "react";

import { createPatient } from "@/app/actions/patients";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { showToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";

export function NewPatientDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await createPatient(formData);
      if (!result.ok) {
        setError(result.error);
        showToast.error(result.error);
        return;
      }
      showToast.success(t.toast.patientCreated);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>{t.actions.newPatient}</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.patient.createTitle}
        description={t.patient.createDescription}
        className="max-h-[90dvh] overflow-y-auto"
        footer={
          <>
            <Button type="submit" form="new-patient-form" disabled={pending}>
              {pending ? t.actions.saving : t.actions.save}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {t.actions.close}
            </Button>
          </>
        }
      >
        <form id="new-patient-form" onSubmit={handleSubmit} className="space-y-4">
          {error ? <p role="alert" className="rounded-lg bg-danger-tint px-3 py-2 text-[14px] text-danger">{error}</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="firstName" label={t.patient.firstName} required />
            <Field id="lastName" label={t.patient.lastName} required />
            <Field id="phone" label={t.patient.phone} type="tel" required dir="ltr" />
            <Field id="email" label={t.patient.email} type="email" dir="ltr" />
            <Field id="dateOfBirth" label={t.patient.dateOfBirth} type="date" dir="ltr" />
            <div className="space-y-1.5">
              <Label htmlFor="gender">{t.patient.gender}</Label>
              <select id="gender" name="gender" defaultValue="" className="h-11 w-full rounded-[10px] border border-hairline bg-surface px-3.5 text-[15px] text-ink focus:border-primary focus:outline-none">
                <option value="">{t.patient.noValue}</option>
                <option value="female">{t.patient.female}</option>
                <option value="male">{t.patient.male}</option>
                <option value="other">{t.patient.other}</option>
              </select>
            </div>
          </div>

          <details className="rounded-xl border border-hairline px-4 py-3">
            <summary className="cursor-pointer text-[14px] font-medium text-ink">{t.patient.additionalInfo}</summary>
            <div className="mt-4 grid gap-4">
              <TextField id="alerts" label={t.patient.alert} />
              <Field id="address" label={t.patient.address} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="emergencyContactName" label={t.patient.emergencyName} />
                <Field id="emergencyContactPhone" label={t.patient.emergencyPhone} type="tel" dir="ltr" />
              </div>
              <TextField id="notes" label={t.patient.notes} />
            </div>
          </details>
        </form>
      </Dialog>
    </>
  );
}

function Field({ id, label, ...props }: { id: string; label: string } & ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} {...props} />
    </div>
  );
}

function TextField({ id, label }: { id: string; label: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} name={id} />
    </div>
  );
}
