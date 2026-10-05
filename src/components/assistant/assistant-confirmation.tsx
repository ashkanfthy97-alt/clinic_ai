"use client";

import { t } from "@/lib/i18n";
import type { AssistantPanelProposal } from "@/lib/assistant/panel-state";
import { Button } from "@/components/ui/button";

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(displayValue).join("، ");
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${key}: ${displayValue(item)}`).join("؛ ");
  return "—";
}

export function AssistantConfirmation({ proposal, busy, onConfirm, onCancel }: {
  proposal: AssistantPanelProposal;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const preview = proposal.preview && typeof proposal.preview === "object" ? proposal.preview as Record<string, unknown> : {};
  return (
    <section aria-labelledby="assistant-confirmation-title" className="space-y-3 rounded-panel border border-warning/30 bg-warning-tint p-4">
      <div>
        <h3 id="assistant-confirmation-title" className="font-semibold text-ink">{t.assistant.confirmTitle}</h3>
        <p className="text-meta text-muted">{t.assistant.confirmDescription}</p>
      </div>
      {typeof preview.summary === "string" && <p className="font-medium text-ink">{preview.summary}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {(["before", "after"] as const).map((key) => (
          <div key={key} className="rounded-field bg-surface p-3">
            <h4 className="mb-1 text-meta font-semibold">{key === "before" ? t.assistant.before : t.assistant.after}</h4>
            <pre className="whitespace-pre-wrap break-words text-meta text-ink">{displayValue(preview[key])}</pre>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onConfirm} disabled={busy}>{busy ? t.actions.saving : t.assistant.confirm}</Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>{t.assistant.cancel}</Button>
      </div>
    </section>
  );
}
