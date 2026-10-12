"use client";

import { useState } from "react";

export function AssistantPanel({ clinicId, role, patientId }: { clinicId: string; role: "doctor" | "receptionist" | "patient"; patientId?: string }) {
  const [result, setResult] = useState("");
  const [pending, setPending] = useState(false);
  async function run(tool: string) {
    if (pending) return;
    setPending(true); setResult("");
    try {
      const endpoint = role === "patient" ? "/api/assistant/public" : `/api/clinics/${clinicId}/assistant`;
      const response = await fetch(endpoint, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(role === "patient" ? { clinicId, tool } : { tool, arguments: patientId ? { patientId } : {} }),
      });
      if (!response.ok) { setResult("دسترسی یا پاسخ دستیار در دسترس نیست."); return; }
      const data = await response.json();
      setResult(JSON.stringify(data.result, null, 2));
    } catch { setResult("ارتباط برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  return <section className="entry-card" aria-label="دستیار محدود کلینیک">
    <h3>دستیار محدود</h3>
    <p>این ابزار در همین سامانه اجرا می‌شود و اطلاعات پرونده به سرویس هوش مصنوعی بیرونی ارسال نمی‌شود.</p>
    {role === "patient" ? <div className="button-row"><button className="button secondary" disabled={pending} onClick={() => run("public_services")}>معرفی خدمات عمومی</button><button className="button secondary" disabled={pending} onClick={() => run("available_times")}>زمان‌های آزاد</button></div> : null}
    {role === "doctor" && patientId ? <button className="button secondary" disabled={pending} onClick={() => run("read_clinical_record")}>نمایش یادداشت‌های مجاز</button> : null}
    {role === "receptionist" ? <div className="button-row"><button className="button secondary" disabled={pending} onClick={() => run("queue_summary")}>خلاصهٔ صف</button><button className="button secondary" disabled={pending} onClick={() => run("scheduling_guidance")}>راهنمای زمان‌بندی</button></div> : null}
    {result ? <pre className="assistant-result" dir="auto">{result}</pre> : null}
  </section>;
}
