"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { saveToothRecord } from "@/app/actions/chart";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { showToast } from "@/components/ui/toast";
import { dateTime, faNum } from "@/lib/format";
import { t } from "@/lib/i18n";
import { toothStatus, toothStatusValues, type ToothStatus } from "@/lib/status";

type Tooth = {
  number: number;
  fdiNumber: number;
  status: ToothStatus;
  note: string | null;
  updatedAt: Date | null;
};

type Treatment = {
  toothRef: number | null;
  procedure: string;
  performedAt: Date;
  notes: string | null;
};

export function ToothPanel({
  patientId,
  tooth,
  treatment,
  readOnly,
  onClose,
}: {
  patientId: number;
  tooth: Tooth | null;
  treatment: Treatment | null;
  readOnly: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tooth) return;
    const formData = new FormData(event.currentTarget);
    const status = String(formData.get("status") ?? "");
    const note = String(formData.get("note") ?? "");
    setError("");
    startTransition(async () => {
      const result = await saveToothRecord(patientId, tooth.fdiNumber, status, note);
      if (!result.ok) {
        setError(result.error);
        showToast.error(result.error);
        return;
      }
      showToast.success(t.toast.toothSaved);
      onClose();
      router.refresh();
    });
  }

  const toothLabel = tooth ? `${t.chart.tooth} ${faNum(tooth.number)}` : t.chart.tooth;

  return (
    <Dialog
      open={Boolean(tooth)}
      onClose={onClose}
      title={toothLabel}
      description={readOnly ? t.chart.readOnly : t.chart.description}
      placement="end"
      className="sm:flex sm:flex-col"
      footer={tooth ? (
        readOnly ? (
          <Button type="button" variant="secondary" onClick={onClose}>{t.actions.close}</Button>
        ) : (
          <>
            <Button type="submit" form="tooth-record-form" disabled={pending}>{pending ? t.actions.saving : t.actions.save}</Button>
            <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>{t.actions.close}</Button>
          </>
        )
      ) : null}
    >
      {tooth ? (
        <>
          {readOnly ? (
            <div className="space-y-4">
              <div>
                <p className="text-meta text-muted">{t.chart.statusLabel}</p>
                <p className="mt-1 font-medium text-ink">{toothStatus[tooth.status].label}</p>
              </div>
              <div>
                <p className="text-meta text-muted">{t.chart.toothNote}</p>
                <p className="mt-1 whitespace-pre-wrap text-[14px] leading-6 text-ink">{tooth.note || t.chart.noNote}</p>
              </div>
              {tooth.updatedAt ? <p className="text-meta text-muted">{t.chart.updatedAt}: {dateTime(tooth.updatedAt)}</p> : null}
            </div>
          ) : (
            <form id="tooth-record-form" onSubmit={handleSubmit} className="space-y-5">
              {error ? <p role="alert" className="rounded-lg bg-danger-tint px-3 py-2 text-[14px] text-danger">{error}</p> : null}
              <div className="space-y-1.5">
                <Label htmlFor="tooth-status">{t.chart.statusLabel}</Label>
                <Select id="tooth-status" name="status" defaultValue={tooth.status} required>
                  {toothStatusValues.map((status) => <option key={status} value={status}>{toothStatus[status].label}</option>)}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tooth-note">{t.chart.toothNote}</Label>
                <Textarea id="tooth-note" name="note" defaultValue={tooth.note ?? ""} maxLength={2000} placeholder={t.chart.notePlaceholder} />
              </div>
              {tooth.updatedAt ? <p className="text-meta text-muted">{t.chart.updatedAt}: {dateTime(tooth.updatedAt)}</p> : null}
            </form>
          )}
          <section className="mt-7 border-t border-hairline pt-5" aria-labelledby="last-tooth-treatment">
            <h3 id="last-tooth-treatment" className="text-[15px] font-semibold text-ink">{t.chart.lastTreatment}</h3>
            {treatment ? (
              <div className="mt-3 rounded-xl bg-sunken p-4">
                <p className="font-medium text-ink">{treatment.procedure}</p>
                <time className="mt-1 block text-meta text-muted" dateTime={treatment.performedAt.toISOString()}>{dateTime(treatment.performedAt)}</time>
                {treatment.notes ? <p className="mt-2 whitespace-pre-wrap text-[14px] leading-6 text-muted">{treatment.notes}</p> : null}
              </div>
            ) : <p className="mt-2 text-[14px] text-muted">{t.chart.noTreatment}</p>}
          </section>
        </>
      ) : null}
    </Dialog>
  );
}
