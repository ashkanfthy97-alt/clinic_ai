import type { AssistantActor, AssistantToolName } from "@/lib/assistant/policy";

export type AssistantToolContext = { actor: AssistantActor };

export type AssistantToolResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "unauthorized" | "forbidden" | "invalid_input" | "not_found" | "unavailable" };

export type AssistantReadToolName = Extract<
  AssistantToolName,
  | "staff.getDailyReport"
  | "staff.searchPatients"
  | "staff.getPatientRecord"
  | "staff.getDentalChart"
  | "staff.getTreatmentProgress"
  | "staff.getSchedule"
  | "staff.findAvailableSlots"
  | "patient.getTreatmentProgress"
  | "patient.getDentalChart"
  | "patient.findAvailableSlots"
>;

export type AssistantReadInput =
  | { tool: "staff.getDailyReport"; input: Record<string, never> }
  | { tool: "staff.searchPatients"; input: { query: string; limit?: number } }
  | { tool: "staff.getPatientRecord" | "staff.getDentalChart" | "staff.getTreatmentProgress"; input: { patientId: number } }
  | { tool: "staff.getSchedule"; input: { doctorId?: number } }
  | { tool: "staff.findAvailableSlots" | "patient.findAvailableSlots"; input: { from: string; to: string; doctorId?: number } }
  | { tool: "patient.getDentalChart" | "patient.getTreatmentProgress"; input: Record<string, never> };

export type AssistantAuditOutcome = "ok" | "forbidden" | "invalid_input" | "not_found" | "unavailable";

export type AssistantAuditEvent = {
  actor: AssistantActor;
  tool: AssistantToolName | string;
  outcome: AssistantAuditOutcome;
  targetId?: number;
};

export type AssistantReadDataSource = {
  read: (request: AssistantReadInput, actor: AssistantActor) => Promise<unknown>;
};
