"use client";
import { useEffect, useRef, useState } from "react";
import { chartTeeth } from "@/lib/dental/numbering";
import { chartRecordForTooth, type DentalChartModel, type DentalToothRecord } from "@/lib/dental/chart-model";
import { toothStatus, toothStatusValues } from "@/lib/dental/status";
import { ToothGlyph } from "./tooth-glyph";
import styles from "./odontogram.module.css";

const fa = (number: number) => new Intl.NumberFormat("fa-IR").format(number);
type Treatment = { toothRef: number | null; procedure: string; notes: string; performedAt: string };
export function DentalOdontogram({ chart, readOnly = false, onSave, treatments = [] }: { chart: DentalChartModel; readOnly?: boolean; onSave?: (record: DentalToothRecord) => Promise<void>; treatments?: Treatment[] }) {
  const [selected, setSelected] = useState<DentalToothRecord | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const panel = useRef<HTMLElement | null>(null), busyRef = useRef(busy);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  const selectedFdi = selected?.fdiNumber;
  useEffect(() => {
    if (!selectedFdi) return;
    const previous = document.activeElement as HTMLElement | null, previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusables = () => [...(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]') ?? [])];
    focusables()[0]?.focus();
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape" && !busyRef.current) { event.preventDefault(); setSelected(null); }
      if (event.key === "Tab") { const entries = focusables(), first = entries[0], last = entries.at(-1); if (!first) { event.preventDefault(); return; } if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }
    }
    document.addEventListener("keydown", keyboard);
    return () => { document.removeEventListener("keydown", keyboard); document.body.style.overflow = previousOverflow; previous?.focus(); };
  }, [selectedFdi]);
  const latest = selected ? treatments.find((entry) => entry.toothRef === selected.fdiNumber) : null;
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !onSave || readOnly || busy) return;
    setBusy(true); setError("");
    try { await onSave(selected); setSelected(null); } catch { setError("ذخیرهٔ دندان انجام نشد؛ وضعیت نوبت و دسترسی را بررسی کنید."); } finally { setBusy(false); }
  }
  return <section className={`${styles.chart} dental-odontogram`} aria-label="چارت دندان‌پزشکی">
    <header><h3>چارت دندان‌پزشکی</h3><p>نمای آناتومیک ۳۲ دندان · {readOnly ? "فقط مشاهده" : "برای ثبت وضعیت و یادداشت، دندان را انتخاب کنید"}</p></header>
    <ul className={styles.legend}>{toothStatusValues.map((status) => <li key={status}><span>{toothStatus[status].marker}</span>{toothStatus[status].label} ({fa(chartTeeth.filter((tooth) => chartRecordForTooth(chart, tooth.fdiNumber).status === status).length)})</li>)}</ul>
    {(["upper", "lower"] as const).map((arch) => <section key={arch} aria-label={arch === "upper" ? "فک بالا" : "فک پایین"}>
      <div className={styles.archHeader}><b>{arch === "upper" ? "فک بالا" : "فک پایین"}</b><span>راست بیمار ← → چپ بیمار</span></div>
      <div dir="ltr" className={styles.scroll}><div className={`${styles.arch} dental-arch`}>
        <svg aria-hidden="true" viewBox="0 0 800 132" preserveAspectRatio="none" className={styles.curve}><path d={arch === "upper" ? "M28 17 Q400 128 772 17" : "M28 115 Q400 4 772 115"} fill="none" stroke="var(--color-primary-tint)" strokeWidth="5" /><path d={arch === "upper" ? "M28 17 Q400 128 772 17" : "M28 115 Q400 4 772 115"} fill="none" stroke="var(--color-primary)" strokeWidth="1.5" opacity="0.24" /></svg>
        {chartTeeth.filter((metadata) => metadata.arch === arch).map((metadata) => {
          const tooth = chartRecordForTooth(chart, metadata.fdiNumber), curve = Math.sin(metadata.position / 15 * Math.PI) * 38;
          return <button key={metadata.fdiNumber} type="button" className={`${styles.tooth} dental-tooth`} aria-label={`دندان ${fa(metadata.number)}: ${toothStatus[tooth.status].label}`} aria-pressed={selected?.fdiNumber === metadata.fdiNumber} onClick={() => { setSelected(tooth); setError(""); }} style={{ left: `${5 + metadata.position / 15 * 90}%`, top: `${arch === "upper" ? curve : 38 - curve}px` }}><ToothGlyph type={metadata.type} status={tooth.status} selected={selected?.fdiNumber === metadata.fdiNumber} flipped={arch === "lower"} rotation={(metadata.position - 7.5) * 4} /><span>{fa(metadata.number)}</span></button>;
        })}
      </div></div>
    </section>)}
    {selected && <div className={styles.backdrop} onClick={() => { if (!busy) setSelected(null); }}><section ref={panel} role="dialog" aria-modal="true" aria-label={`دندان ${fa(chartTeeth.find((t) => t.fdiNumber === selected.fdiNumber)!.number)}`} className={styles.panel} onClick={(event) => event.stopPropagation()}>
      <h3>دندان {fa(chartTeeth.find((t) => t.fdiNumber === selected.fdiNumber)!.number)}</h3>
      <p>شمارهٔ FDI: {fa(selected.fdiNumber)}</p>
      <form onSubmit={save}>
        <label>وضعیت دندان<select autoFocus disabled={readOnly || busy} value={selected.status} onChange={(event) => setSelected({ ...selected, status: event.target.value as DentalToothRecord["status"] })}>{toothStatusValues.map((status) => <option key={status} value={status}>{toothStatus[status].label}</option>)}</select></label>
        <label>یادداشت دندان<textarea maxLength={2000} rows={5} readOnly={readOnly} disabled={busy} value={selected.note ?? ""} onChange={(event) => setSelected({ ...selected, note: event.target.value })} /></label>
        {selected.updatedAt && <p>آخرین تغییر: {new Date(selected.updatedAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</p>}
        {error && <p role="alert">{error}</p>}
        {!readOnly && <button className="button primary" disabled={busy || !onSave}>{busy ? "در حال ذخیره…" : "ذخیرهٔ وضعیت و یادداشت"}</button>}
        <button className="button secondary" type="button" disabled={busy} onClick={() => setSelected(null)}>بستن</button>
      </form>
      <hr /><h4>آخرین درمان این دندان</h4>{latest ? <div><b>{latest.procedure}</b><p>{new Date(latest.performedAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</p><p>{latest.notes}</p></div> : <p>هنوز درمانی برای این دندان ثبت نشده است.</p>}
    </section></div>}
  </section>;
}
