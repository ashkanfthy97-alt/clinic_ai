"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ClinicAssistantLauncher } from "@/components/dental/assistant-launcher";
import { VoiceAvailability } from "@/components/dental/voice-availability";
import { DentalOdontogram } from "@/components/dental/odontogram";
import { DentalTreatmentsPanel, type TreatmentItem } from "@/components/dental/treatments-panel";
import { normalizeDentalChart, type DentalToothRecord } from "@/lib/dental/chart-model";
import { SpecialtyRecordsPanel } from "@/components/specialty-records-panel";
import { AssistantPanel } from "@/components/assistant-panel";
import { ApiForm } from "@/components/api-form";

type Revision = { revision: number; body: string; createdAt: string };
type Note = { id: string; appointmentId: string; specialty: string; revisions: Revision[] };
type Tooth = { tooth: number; surface: string; condition: string };
type Chart = { teeth: Tooth[]; records?: DentalToothRecord[] } | null;

const surfaces: Record<string, string> = { mesial: "مزیال", distal: "دیستال", occlusal: "سطح جونده", incisal: "لبهٔ برنده", buccal: "گونه‌ای", lingual: "زبانی", cervical: "طوق دندان" };
const conditions: Record<string, string> = { healthy: "سالم", caries: "پوسیدگی", restoration: "ترمیم‌شده", missing: "از دست‌رفته", crown: "روکش", implant: "ایمپلنت", unknown: "نامشخص" };
const dateFa = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(value));
const latinDigits = (value: string) => value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

async function fetchEncounterData(notesEndpoint: string, dentalEndpoint: string, patientId: string, appointmentId: string, specialty: string) {
  const query = new URLSearchParams({ patientId, appointmentId });
  const noteResponse = await fetch(`${notesEndpoint}?${query}`, { cache: "no-store", credentials: "same-origin" });
  if (!noteResponse.ok) throw new Error();
  const noteData = await noteResponse.json();
  let chartData: { chart?: Chart } = {};
  let treatments: TreatmentItem[] = [];
  if (specialty === "دندان‌پزشکی") {
    const chartResponse = await fetch(`${dentalEndpoint}?${query}`, { cache: "no-store", credentials: "same-origin" });
    if (!chartResponse.ok) throw new Error();
    chartData = await chartResponse.json();
    const treatmentResponse = await fetch(`${dentalEndpoint.replace("dental-chart", "treatments")}?${query}`, { cache: "no-store", credentials: "same-origin" });
    if (!treatmentResponse.ok) throw new Error();
    treatments = (await treatmentResponse.json()).treatments;
  }
  return { treatments, notes: Array.isArray(noteData.notes) ? noteData.notes as Note[] : [], chart: chartData.chart ?? (specialty === "دندان‌پزشکی" ? { teeth: [] } : null) };
}

export function ClinicalEncounterPanel({ clinicId, patientId, appointmentId, specialty }: { clinicId: string; patientId: string; appointmentId: string; specialty: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [treatments, setTreatments] = useState<TreatmentItem[]>([]);
  const [chart, setChart] = useState<Chart>(null);
  const [loaded, setLoaded] = useState(false);
  const [busyNote, setBusyNote] = useState("");
  const [revisionText, setRevisionText] = useState<Record<string, string>>({});
  const [tooth, setTooth] = useState("");
  const [surface, setSurface] = useState("occlusal");
  const [condition, setCondition] = useState("healthy");
  const [message, setMessage] = useState("");
  const notesEndpoint = `/api/clinics/${clinicId}/clinical/notes`;
  const dentalEndpoint = `/api/clinics/${clinicId}/clinical/dental-chart`;

  const refresh = useCallback(async () => {
    try {
      const data = await fetchEncounterData(notesEndpoint, dentalEndpoint, patientId, appointmentId, specialty);
      setNotes(data.notes); setChart(data.chart); setTreatments(data.treatments); setMessage("");
    } catch { setMessage("دریافت پروندهٔ این نوبت ممکن نشد."); }
    finally { setLoaded(true); }
  }, [appointmentId, dentalEndpoint, notesEndpoint, patientId, specialty]);

  useEffect(() => {
    let mounted = true;
    void fetchEncounterData(notesEndpoint, dentalEndpoint, patientId, appointmentId, specialty)
      .then((data) => { if (mounted) { setNotes(data.notes); setChart(data.chart); setTreatments(data.treatments); setLoaded(true); } })
      .catch(() => { if (mounted) { setMessage("دریافت پروندهٔ این نوبت ممکن نشد."); setLoaded(true); } });
    return () => { mounted = false; };
  }, [appointmentId, dentalEndpoint, notesEndpoint, patientId, specialty]);

  async function addRevision(noteId: string) {
    const body = revisionText[noteId]?.trim();
    if (!body || busyNote) return;
    setBusyNote(noteId); setMessage("");
    try {
      const response = await fetch(notesEndpoint, { method: "PATCH", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noteId, patientId, appointmentId, body }) });
      if (!response.ok) throw new Error();
      setRevisionText((current) => ({ ...current, [noteId]: "" }));
      setMessage("اصلاحیهٔ یادداشت ثبت شد.");
      await refresh();
    } catch { setMessage("ثبت اصلاحیه انجام نشد. دسترسی نوبت را بررسی کنید."); }
    finally { setBusyNote(""); }
  }

  async function saveTooth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = Number(latinDigits(tooth));
    if (!Number.isInteger(number) || !/^[1-4][1-8]$/.test(String(number)) || !chart) { setMessage("شمارهٔ دندان باید بین ۱۱ تا ۴۸ باشد."); return; }
    setBusyNote("chart"); setMessage("");
    try {
      const response = await fetch(dentalEndpoint, { method: "PUT", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId, appointmentId, tooth: { tooth: number, surface, condition } }) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setChart(data.chart);
      setTooth("");
      setMessage("چارت دندان‌پزشکی ذخیره شد.");
    } catch { setMessage("ذخیرهٔ چارت انجام نشد. تخصص و دسترسی نوبت را بررسی کنید."); }
    finally { setBusyNote(""); }
  }

  async function saveRecord(record: DentalToothRecord) {
    const response = await fetch(dentalEndpoint, { method: "PUT", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId, appointmentId, record }) });
    if (!response.ok) throw new Error();
    setChart((await response.json()).chart);
  }

  return <div className="clinical-encounter-panel">
    <ClinicAssistantLauncher clinicId={clinicId} role="doctor" patientId={patientId} appointmentId={appointmentId} inline />
    <VoiceAvailability />
    <AssistantPanel clinicId={clinicId} role="doctor" patientId={patientId} appointmentId={appointmentId} onDraftSaved={() => void refresh()} />
    <ApiForm endpoint={notesEndpoint} submitLabel="ثبت یادداشت درمانی" successMessage="یادداشت رمزگذاری شد و ثبت شد." refresh onSuccess={() => void refresh()} fixedValues={{ patientId, appointmentId, specialty }} fields={[{ name: "body", label: "یادداشت درمانی", type: "textarea", required: true, minLength: 1, maxLength: 12000 }]} />
    <section className="entry-card" aria-label="یادداشت‌های این نوبت">
      <h3>یادداشت‌ها و اصلاحیه‌های این نوبت</h3>
      {!loaded ? <p>در حال دریافت پرونده…</p> : notes.length ? notes.map((note) => <article key={note.id} className="clinical-note">
        <h4>یادداشت · {note.specialty}</h4>
        {note.revisions.map((revision) => <div key={revision.revision} className="note-revision"><p>نسخهٔ {new Intl.NumberFormat("fa-IR").format(revision.revision)} · {dateFa(revision.createdAt)}</p><p dir="auto">{revision.body}</p></div>)}
        <label className="field-label" htmlFor={`revision-${note.id}`}>افزودن اصلاحیه</label>
        <textarea id={`revision-${note.id}`} className="text-area" maxLength={12000} rows={3} value={revisionText[note.id] ?? ""} onChange={(event) => setRevisionText((current) => ({ ...current, [note.id]: event.target.value }))} />
        <button className="button secondary" disabled={busyNote !== "" || !(revisionText[note.id] ?? "").trim()} onClick={() => void addRevision(note.id)}>ثبت اصلاحیه</button>
      </article>) : <p>برای این نوبت یادداشتی ثبت نشده است.</p>}
    </section>
    {specialty === "دندان‌پزشکی" && loaded && chart ? <><DentalOdontogram chart={normalizeDentalChart(chart)} treatments={treatments} onSave={saveRecord} /><DentalTreatmentsPanel clinicId={clinicId} patientId={patientId} appointmentId={appointmentId} /></> : null}
    {["غربالگری", "فیزیوتراپی", "داخلی"].includes(specialty) ? <SpecialtyRecordsPanel clinicId={clinicId} patientId={patientId} appointmentId={appointmentId} specialty={specialty as "غربالگری" | "فیزیوتراپی" | "داخلی"} /> : null}
    {specialty === "دندان‌پزشکی" ? <section className="entry-card" aria-label="چارت دندان‌پزشکی">
      <h3>چارت دندان‌پزشکی همین نوبت</h3>
      {!loaded ? <p>در حال دریافت چارت…</p> : chart?.teeth.length ? <ul>{chart.teeth.map((item) => <li key={`${item.tooth}-${item.surface}`}>دندان {new Intl.NumberFormat("fa-IR").format(item.tooth)} · {surfaces[item.surface] ?? "سطح دیگر"} · {conditions[item.condition] ?? "نامشخص"}</li>)}</ul> : <p>هنوز موردی در چارت ثبت نشده است.</p>}
      <form onSubmit={saveTooth}>
        <label className="field-label" htmlFor={`tooth-${appointmentId}`}>شمارهٔ دندان</label><input id={`tooth-${appointmentId}`} className="text-input" inputMode="numeric" required value={tooth} onChange={(event) => setTooth(event.target.value)} />
        <label className="field-label" htmlFor={`surface-${appointmentId}`}>سطح</label><select id={`surface-${appointmentId}`} className="text-input" value={surface} onChange={(event) => setSurface(event.target.value)}>{Object.entries(surfaces).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <label className="field-label" htmlFor={`condition-${appointmentId}`}>وضعیت</label><select id={`condition-${appointmentId}`} className="text-input" value={condition} onChange={(event) => setCondition(event.target.value)}>{Object.entries(conditions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button className="button secondary" disabled={busyNote !== "" || !chart}>ذخیرهٔ وضعیت دندان</button>
      </form>
    </section> : null}
    {message ? <p role="status" aria-live="polite">{message}</p> : null}
  </div>;
}
