"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { updatePatientNotes } from "@/app/actions/patients";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { showToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";

export function NotesEditor({ patientId, notes }: { patientId: number; notes: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await updatePatientNotes(patientId, formData);
      if (!result.ok) {
        setError(result.error);
        showToast.error(result.error);
        return;
      }
      showToast.success(t.toast.notesSaved);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <Textarea name="notes" defaultValue={notes ?? ""} maxLength={5000} aria-label={t.patient.notes} />
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pending}>{pending ? t.actions.saving : t.actions.save}</Button>
      </div>
    </form>
  );
}
