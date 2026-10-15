import { toChartNumber } from "./numbering";
import { toothStatusValues, type ToothStatus } from "./status";

export type DentalToothRecord = { fdiNumber: number; status: ToothStatus; note: string | null; updatedAt: string };
export type DentalChartModel = { teeth: Array<{ tooth: number; surface: string; condition: string }>; records: DentalToothRecord[] };
export function normalizeDentalChart(value: unknown): DentalChartModel {
  if (!value || typeof value !== "object") throw new Error("Invalid dental chart");
  const chart = value as DentalChartModel;
  if (!Array.isArray(chart.teeth) || chart.teeth.length > 224) throw new Error("Invalid dental chart");
  const teeth = chart.teeth.map((entry) => {
    if (!entry || toChartNumber(entry.tooth) === null || !["mesial", "distal", "occlusal", "incisal", "buccal", "lingual", "cervical"].includes(entry.surface) || !["healthy", "caries", "restoration", "missing", "crown", "implant", "unknown"].includes(entry.condition)) throw new Error("Invalid dental chart");
    return { tooth: entry.tooth, surface: entry.surface, condition: entry.condition };
  });
  const records = chart.records ?? [];
  if (!Array.isArray(records) || records.length > 32) throw new Error("Invalid dental chart");
  const seen = new Set<number>();
  return { teeth, records: records.map((record) => {
    if (!record || toChartNumber(record.fdiNumber) === null || seen.has(record.fdiNumber) || !toothStatusValues.includes(record.status) || (record.note !== null && (typeof record.note !== "string" || record.note.length > 2000)) || typeof record.updatedAt !== "string" || !Number.isFinite(Date.parse(record.updatedAt))) throw new Error("Invalid dental chart");
    seen.add(record.fdiNumber);
    return { fdiNumber: record.fdiNumber, status: record.status, note: record.note, updatedAt: record.updatedAt };
  }) };
}
export function chartRecordForTooth(chart: DentalChartModel, fdiNumber: number): DentalToothRecord {
  const saved = chart.records.find((record) => record.fdiNumber === fdiNumber);
  if (saved) return saved;
  const surface = chart.teeth.find((tooth) => tooth.tooth === fdiNumber);
  const status = surface?.condition === "restoration" ? "filled" : surface?.condition;
  return { fdiNumber, status: toothStatusValues.includes(status as ToothStatus) ? status as ToothStatus : "healthy", note: null, updatedAt: "" };
}
