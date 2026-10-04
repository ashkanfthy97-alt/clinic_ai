export type PatientCalendarSlot = {
  startAt: Date;
  endAt: Date;
  state: "available" | "reserved";
};

export function toPatientBusySlots<T extends { startAt: Date; endAt: Date; status: string }>(rows: T[]): PatientCalendarSlot[] {
  return rows
    .filter((row) => row.status === "scheduled" || row.status === "confirmed")
    .map((row) => ({ startAt: row.startAt, endAt: row.endAt, state: "reserved" as const }));
}
