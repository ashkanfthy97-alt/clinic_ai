import type { UserRole } from "@/lib/status";

export type AssistantRole = UserRole | "patient";

export type AssistantActor =
  | { kind: "staff"; userId: number; role: "doctor" | "receptionist" }
  | { kind: "patient"; patientId: number; patientAccountId: number };

export type AssistantToolName =
  | "staff.getDailyReport"
  | "staff.searchPatients"
  | "staff.getPatientRecord"
  | "staff.getDentalChart"
  | "staff.getTreatmentProgress"
  | "staff.getSchedule"
  | "staff.findAvailableSlots"
  | "staff.updatePatientProfile"
  | "staff.updateMedicalHistory"
  | "staff.updatePatientNote"
  | "staff.updateDentalChart"
  | "staff.createTreatment"
  | "staff.updateTreatment"
  | "staff.completeTreatment"
  | "staff.createAppointment"
  | "staff.updateAppointment"
  | "staff.cancelAppointment"
  | "staff.updateDoctorAvailability"
  | "patient.getTreatmentProgress"
  | "patient.getDentalChart"
  | "patient.findAvailableSlots"
  | "patient.bookAppointment";

export type AssistantWriteToolName = Extract<
  AssistantToolName,
  | "staff.updatePatientProfile"
  | "staff.updateMedicalHistory"
  | "staff.updatePatientNote"
  | "staff.updateDentalChart"
  | "staff.createTreatment"
  | "staff.updateTreatment"
  | "staff.completeTreatment"
  | "staff.createAppointment"
  | "staff.updateAppointment"
  | "staff.cancelAppointment"
  | "staff.updateDoctorAvailability"
  | "patient.bookAppointment"
>;

const staffTools = [
  "staff.getDailyReport",
  "staff.searchPatients",
  "staff.getPatientRecord",
  "staff.getDentalChart",
  "staff.getTreatmentProgress",
  "staff.getSchedule",
  "staff.findAvailableSlots",
  "staff.updatePatientProfile",
  "staff.updateMedicalHistory",
  "staff.updatePatientNote",
  "staff.updateDentalChart",
  "staff.createTreatment",
  "staff.updateTreatment",
  "staff.completeTreatment",
  "staff.createAppointment",
  "staff.updateAppointment",
  "staff.cancelAppointment",
  "staff.updateDoctorAvailability",
] as const satisfies readonly AssistantToolName[];

const patientTools = [
  "patient.getTreatmentProgress",
  "patient.getDentalChart",
  "patient.findAvailableSlots",
  "patient.bookAppointment",
] as const satisfies readonly AssistantToolName[];

const toolsByRole: Record<AssistantRole, readonly AssistantToolName[]> = {
  doctor: staffTools,
  receptionist: staffTools,
  patient: patientTools,
};

export function getAssistantToolsForRole(role: AssistantRole): readonly AssistantToolName[] {
  return toolsByRole[role] ?? [];
}

export function isAssistantToolAllowed(role: AssistantRole, tool: AssistantToolName): boolean {
  return getAssistantToolsForRole(role).includes(tool);
}
