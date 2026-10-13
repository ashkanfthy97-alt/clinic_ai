"use client";

import { useState } from "react";

type PendingDraft = { confirmationToken: string; body: string };
type AssistantTool = "public_services" | "available_times" | "queue_summary" | "scheduling_guidance" | "read_clinical_record" | "draft_note";

const count = (value: unknown) => new Intl.NumberFormat("fa-IR").format(typeof value === "number" ? value : 0);
const currencyLabel = (value: unknown) => ({ IRR: "ریال", IRT: "تومان", USD: "دلار" } as Record<string, string>)[String(value ?? "")] ?? "";
function localDate(value: unknown) {
  const date = new Date(typeof value === "string" ? value : "");
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(date) : "زمان نامشخص";
}

export function formatAssistantResult(tool: AssistantTool, value: unknown): string {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  if (tool === "public_services") {
    const services = Array.isArray(data.services) ? data.services as Array<Record<string, unknown>> : [];
    return services.length ? `خدمات قابل ارائه:\n${services.map((item) => `• ${String(item.name ?? "خدمت")}${typeof item.priceAmount === "number" ? ` · ${count(item.priceAmount)} ${currencyLabel(item.currency)}` : ""}`).join("\n")}` : "در حال حاضر خدمتی برای نمایش پیدا نشد.";
  }
  if (tool === "available_times") {
    const slots = Array.isArray(data.slots) ? data.slots as Array<Record<string, unknown>> : [];
    return slots.length ? `زمان‌های آزاد:\n${slots.map((slot) => `• ${localDate(slot.startsAt)}`).join("\n")}` : "در بازهٔ بررسی‌شده زمان آزادی پیدا نشد.";
  }
  if (tool === "queue_summary") return `خلاصهٔ صف پذیرش\nنوبت‌های تأییدشده یا مراجعه‌کرده: ${count(data.scheduledOrArrived)}\nدرخواست‌های در انتظار پیگیری: ${count(data.openContactRequests)}`;
  if (tool === "scheduling_guidance") return typeof data.guidance === "string" ? data.guidance : "برای تغییر زمان، ظرفیت و دسترسی همان شعبه را بررسی کنید.";
  if (tool === "read_clinical_record") {
    const notes = Array.isArray(data.notes) ? data.notes as Array<Record<string, unknown>> : [];
    if (!notes.length) return "یادداشت درمانی مجازی برای این نوبت پیدا نشد.";
    return `یادداشت‌های درمانی مجاز (${count(notes.length)} مورد)\n\n${notes.map((note, index) => {
      const revisions = Array.isArray(note.revisions) ? note.revisions as Array<Record<string, unknown>> : [];
      return `یادداشت ${count(index + 1)}\n${revisions.map((revision) => `${localDate(revision.createdAt)}\n${String(revision.body ?? "")}`).join("\n\n")}`;
    }).join("\n\nــــــــــــــــــــ\n\n")}`;
  }
  return "درخواست انجام شد.";
}

export function AssistantPanel({ clinicId, role, patientId, appointmentId, onDraftSaved }: { clinicId: string; role: "doctor" | "receptionist" | "patient"; patientId?: string; appointmentId?: string; onDraftSaved?: () => void | Promise<void> }) {
  const [result, setResult] = useState("");
  const [pending, setPending] = useState(false);
  const [draftBody, setDraftBody] = useState("");
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null);
  async function request(tool: AssistantTool, body?: string, confirmationToken?: string) {
    if (pending) return;
    setPending(true); setResult("");
    try {
      const endpoint = role === "patient" ? "/api/assistant/public" : `/api/clinics/${clinicId}/assistant`;
      const requestBody = role === "patient" ? { clinicId, tool } : confirmationToken ? {
        action: "confirm_draft", patientId, appointmentId, body, confirmationToken,
      } : { tool, arguments: patientId ? { patientId, ...(appointmentId ? { appointmentId } : {}) } : {}, ...(tool === "draft_note" ? { patientId, appointmentId, body } : {}) };
      const response = await fetch(endpoint, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setResult("دسترسی یا پاسخ دستیار در دسترس نیست."); return; }
      if (tool === "draft_note" && !confirmationToken && typeof data.confirmationToken === "string") {
        setPendingDraft({ confirmationToken: data.confirmationToken, body: body ?? "" });
        setResult(typeof data.summary === "string" ? data.summary : "پیش‌نویس برای بازبینی آماده است.");
      } else if (confirmationToken) {
        setPendingDraft(null); setDraftBody("");
        setResult("یادداشت درمانی با تأیید شما در همین نوبت ثبت شد.");
        await onDraftSaved?.();
      } else {
        setResult(formatAssistantResult(tool, data.result));
      }
    } catch { setResult("ارتباط برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }

  return <section className="entry-card" aria-label="دستیار محدود کلینیک">
    <h3>دستیار محدود</h3>
    <p>این ابزار در همین سامانه اجرا می‌شود و اطلاعات پرونده به سرویس هوش مصنوعی بیرونی ارسال نمی‌شود.</p>
    {role === "patient" ? <div className="button-row"><button className="button secondary" disabled={pending} onClick={() => request("public_services")}>معرفی خدمات عمومی</button><button className="button secondary" disabled={pending} onClick={() => request("available_times")}>زمان‌های آزاد</button></div> : null}
    {role === "doctor" && patientId && appointmentId ? <>
      <div className="button-row"><button className="button secondary" disabled={pending} onClick={() => request("read_clinical_record")}>نمایش یادداشت‌های همین نوبت</button></div>
      <label className="field-label" htmlFor={`assistant-draft-${appointmentId}`}>متن پیشنهادی یادداشت</label>
      <textarea id={`assistant-draft-${appointmentId}`} className="text-area" value={draftBody} onChange={(event) => { setDraftBody(event.target.value); if (pendingDraft) setPendingDraft(null); }} disabled={pending || Boolean(pendingDraft)} maxLength={12000} rows={5} />
      <button className="button secondary" disabled={pending || Boolean(pendingDraft) || !draftBody.trim()} onClick={() => request("draft_note", draftBody)}>آماده‌سازی برای بازبینی</button>
      {pendingDraft ? <div className="entry-card" aria-label="بازبینی پیش‌نویس">
        <h4>بازبینی پیش از ثبت</h4>
        <p>این متن برای نوبت انتخاب‌شده آماده شده است. پیش از ثبت، متن را کامل بخوانید.</p>
        <pre className="preserve-lines" dir="auto">{pendingDraft.body}</pre>
        <div className="button-row"><button className="button" disabled={pending} onClick={() => request("draft_note", pendingDraft.body, pendingDraft.confirmationToken)}>تأیید و ثبت در پرونده</button><button className="button secondary" disabled={pending} onClick={() => { setPendingDraft(null); setResult("پیش‌نویس کنار گذاشته شد."); }}>بازگشت و ویرایش</button></div>
      </div> : null}
    </> : null}
    {role === "receptionist" ? <div className="button-row"><button className="button secondary" disabled={pending} onClick={() => request("queue_summary")}>خلاصهٔ صف</button><button className="button secondary" disabled={pending} onClick={() => request("scheduling_guidance")}>راهنمای زمان‌بندی</button></div> : null}
    {result ? <pre className="preserve-lines" dir="auto" aria-live="polite">{result}</pre> : null}
  </section>;
}
