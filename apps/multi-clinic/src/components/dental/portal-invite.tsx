"use client";
import { useState } from "react";
export function PortalInvite({ clinicId, patientId, treatmentId }: { clinicId: string; patientId: string; treatmentId?: string }) {
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  async function send() { if (busy) return; setBusy(true); setMessage(""); try { const response = await fetch(`/api/clinics/${clinicId}/patients/portal-invite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId, treatmentId }) }); if (!response.ok) throw new Error(); setMessage((await response.json()).message); } catch { setMessage("ارسال لینک انجام نشد؛ دسترسی و سرویس ارسال را بررسی کنید."); } finally { setBusy(false); } }
  return <div><button type="button" className="button secondary" onClick={() => void send()} disabled={busy}>{busy ? "در حال ارسال…" : treatmentId ? "تلاش مجدد برای ارسال لینک درمان" : "ارسال دعوت ورود بیمار"}</button><p role="status">{message}</p></div>;
}
