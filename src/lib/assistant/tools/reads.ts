import { and, desc, eq, gte, ilike, isNull, lt, or } from "drizzle-orm";

import { isAssistantToolAllowed, type AssistantActor, type AssistantToolName } from "@/lib/assistant/policy";
import { auditAssistantTool } from "@/lib/assistant/audit";
import { clinicDayRange } from "@/lib/clinic-time";
import type { AssistantAuditEvent, AssistantReadDataSource, AssistantReadInput, AssistantReadToolName, AssistantToolContext, AssistantToolResult } from "@/lib/assistant/tools/types";

const staffReadTools = new Set<AssistantReadToolName>([
  "staff.getDailyReport", "staff.searchPatients", "staff.getPatientRecord", "staff.getDentalChart",
  "staff.getTreatmentProgress", "staff.getSchedule", "staff.findAvailableSlots",
]);

const sensitiveField = /^(?:password[_-]?(?:hash)?|credentials?|.*secret.*|.*signingkey.*|tokenhash|patientaccountid)$/i;

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !sensitiveField.test(key)).map(([key, entry]) => [key, sanitize(entry)]));
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function strictKeys(input: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(input).every((key) => allowed.includes(key));
}

function positiveId(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function validate(tool: AssistantReadToolName, raw: unknown): AssistantReadInput | null {
  if (!isRecord(raw)) return null;
  switch (tool) {
    case "staff.getDailyReport":
    case "patient.getDentalChart":
    case "patient.getTreatmentProgress":
      return Object.keys(raw).length === 0 ? { tool, input: {} } as AssistantReadInput : null;
    case "staff.searchPatients": {
      if (!strictKeys(raw, ["query", "limit"]) || typeof raw.query !== "string") return null;
      const query = raw.query.trim();
      if (query.length < 2 || query.length > 100) return null;
      if (raw.limit !== undefined && (!Number.isSafeInteger(raw.limit) || Number(raw.limit) < 1 || Number(raw.limit) > 20)) return null;
      return { tool, input: { query, ...(raw.limit === undefined ? {} : { limit: Number(raw.limit) }) } };
    }
    case "staff.getPatientRecord":
    case "staff.getDentalChart":
    case "staff.getTreatmentProgress":
      return strictKeys(raw, ["patientId"]) && positiveId(raw.patientId) ? { tool, input: { patientId: raw.patientId } } : null;
    case "staff.getSchedule":
      return strictKeys(raw, ["doctorId"]) && (raw.doctorId === undefined || positiveId(raw.doctorId))
        ? { tool, input: raw.doctorId === undefined ? {} : { doctorId: raw.doctorId } }
        : null;
    case "staff.findAvailableSlots":
    case "patient.findAvailableSlots": {
      if (!strictKeys(raw, ["from", "to", "doctorId"]) || typeof raw.from !== "string" || typeof raw.to !== "string") return null;
      const from = new Date(raw.from);
      const to = new Date(raw.to);
      if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to <= from || to.getTime() - from.getTime() > 90 * 86400000) return null;
      if (raw.doctorId !== undefined && !positiveId(raw.doctorId)) return null;
      return { tool, input: { from: from.toISOString(), to: to.toISOString(), ...(raw.doctorId === undefined ? {} : { doctorId: Number(raw.doctorId) }) } };
    }
  }
}

function getTargetId(input: AssistantReadInput): number | undefined {
  return "patientId" in input.input ? input.input.patientId : undefined;
}

function safeActor(actor: unknown): actor is AssistantActor {
  if (!isRecord(actor)) return false;
  if (actor.kind === "staff") return positiveId(actor.userId) && positiveId(actor.clinicId) && (actor.role === "doctor" || actor.role === "receptionist");
  return actor.kind === "patient" && positiveId(actor.patientId) && positiveId(actor.patientAccountId) && positiveId(actor.clinicId);
}

async function defaultRead(request: AssistantReadInput, actor: AssistantActor): Promise<unknown> {
  const [{ db }, schema] = await Promise.all([import("@/db"), import("@/db/schema")]);
  const { appointments, clinicMemberships, doctorScheduleSettings, doctorTimeOff, doctorWeeklyAbsences, doctorWorkingDays, medicalHistories, patients, toothRecords, treatmentRecords, users } = schema;
  const clinicId = actor.clinicId;
  const patientId = request.tool.startsWith("patient.") && actor.kind === "patient"
    ? actor.patientId
    : "patientId" in request.input ? request.input.patientId : undefined;
  const activePatientExists = async (id: number) => (await db.select({ id: patients.id }).from(patients)
    .where(and(eq(patients.id, id), eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1)).length > 0;

  switch (request.tool) {
    case "staff.searchPatients": {
      const term = `%${request.input.query.replace(/[\\%_]/g, "\\$&")}%`;
      return db.select({ id: patients.id, code: patients.code, firstName: patients.firstName, lastName: patients.lastName, phone: patients.phone, email: patients.email, status: patients.status, alerts: medicalHistories.alerts })
        .from(patients).leftJoin(medicalHistories, and(eq(patients.id, medicalHistories.patientId), eq(medicalHistories.clinicId, clinicId)))
        .where(and(eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt), or(ilike(patients.code, term), ilike(patients.firstName, term), ilike(patients.lastName, term), ilike(patients.phone, term))!))
        .orderBy(patients.lastName, patients.firstName).limit(request.input.limit ?? 10);
    }
    case "staff.getPatientRecord": {
      const id = request.input.patientId;
      if (!(await activePatientExists(id))) return null;
      const [profile, history, visits, chart, treatments] = await Promise.all([
        db.select({ id: patients.id, code: patients.code, firstName: patients.firstName, lastName: patients.lastName, phone: patients.phone, email: patients.email, dateOfBirth: patients.dateOfBirth, gender: patients.gender, address: patients.address, emergencyContactName: patients.emergencyContactName, emergencyContactPhone: patients.emergencyContactPhone, notes: patients.notes, status: patients.status }).from(patients).where(and(eq(patients.id, id), eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1),
        db.select({ allergies: medicalHistories.allergies, conditions: medicalHistories.conditions, medications: medicalHistories.medications, alerts: medicalHistories.alerts }).from(medicalHistories).where(and(eq(medicalHistories.patientId, id), eq(medicalHistories.clinicId, clinicId))).limit(1),
        db.select({ id: appointments.id, startAt: appointments.startAt, endAt: appointments.endAt, status: appointments.status, reason: appointments.reason, notes: appointments.notes, dentistName: users.fullName }).from(appointments).innerJoin(users, eq(appointments.dentistId, users.id)).where(and(eq(appointments.patientId, id), eq(appointments.clinicId, clinicId), isNull(appointments.deletedAt))).orderBy(desc(appointments.startAt)).limit(100),
        db.select({ fdiNumber: toothRecords.fdiNumber, status: toothRecords.status, note: toothRecords.note, updatedAt: toothRecords.updatedAt }).from(toothRecords).where(and(eq(toothRecords.patientId, id), eq(toothRecords.clinicId, clinicId))).orderBy(toothRecords.fdiNumber),
        db.select({ id: treatmentRecords.id, performedAt: treatmentRecords.performedAt, procedure: treatmentRecords.procedure, notes: treatmentRecords.notes, toothRef: treatmentRecords.toothRef, dentistName: users.fullName }).from(treatmentRecords).innerJoin(users, eq(treatmentRecords.dentistId, users.id)).where(and(eq(treatmentRecords.patientId, id), eq(treatmentRecords.clinicId, clinicId))).orderBy(desc(treatmentRecords.performedAt)),
      ]);
      return profile[0] ? { profile: profile[0], medicalHistory: history[0] ?? null, appointments: visits, dentalChart: chart, treatments } : null;
    }
    case "staff.getDentalChart":
    case "patient.getDentalChart": {
      if (!patientId || !(await activePatientExists(patientId))) return null;
      const [teeth, treatments] = await Promise.all(request.tool.startsWith("patient.")
        ? [
            db.select({ fdiNumber: toothRecords.fdiNumber, status: toothRecords.status, updatedAt: toothRecords.updatedAt }).from(toothRecords).where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, clinicId))).orderBy(toothRecords.fdiNumber),
            db.select({ toothRef: treatmentRecords.toothRef, procedure: treatmentRecords.procedure, performedAt: treatmentRecords.performedAt }).from(treatmentRecords).where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, clinicId))).orderBy(desc(treatmentRecords.performedAt)),
          ]
        : [
            db.select({ fdiNumber: toothRecords.fdiNumber, status: toothRecords.status, note: toothRecords.note, updatedAt: toothRecords.updatedAt }).from(toothRecords).where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, clinicId))).orderBy(toothRecords.fdiNumber),
            db.select({ toothRef: treatmentRecords.toothRef, procedure: treatmentRecords.procedure, performedAt: treatmentRecords.performedAt, notes: treatmentRecords.notes }).from(treatmentRecords).where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, clinicId))).orderBy(desc(treatmentRecords.performedAt)),
          ]);
      return { teeth, treatments };
    }
    case "staff.getTreatmentProgress":
    case "patient.getTreatmentProgress":
      if (!patientId || !(await activePatientExists(patientId))) return null;
      return request.tool.startsWith("patient.")
        ? db.select({ performedAt: treatmentRecords.performedAt, procedure: treatmentRecords.procedure, toothRef: treatmentRecords.toothRef, dentistName: users.fullName })
          .from(treatmentRecords).innerJoin(users, eq(treatmentRecords.dentistId, users.id)).where(and(eq(treatmentRecords.patientId, patientId!), eq(treatmentRecords.clinicId, clinicId))).orderBy(desc(treatmentRecords.performedAt))
        : db.select({ performedAt: treatmentRecords.performedAt, procedure: treatmentRecords.procedure, toothRef: treatmentRecords.toothRef, notes: treatmentRecords.notes, dentistName: users.fullName })
        .from(treatmentRecords).innerJoin(users, eq(treatmentRecords.dentistId, users.id)).where(and(eq(treatmentRecords.patientId, patientId), eq(treatmentRecords.clinicId, clinicId))).orderBy(desc(treatmentRecords.performedAt));
    case "staff.getDailyReport":
      {
      const { start, end } = clinicDayRange(new Date());
      return db.select({ id: appointments.id, startAt: appointments.startAt, endAt: appointments.endAt, status: appointments.status, reason: appointments.reason, patient: { id: patients.id, firstName: patients.firstName, lastName: patients.lastName, phone: patients.phone }, dentist: { id: users.id, fullName: users.fullName } })
        .from(appointments).innerJoin(patients, eq(appointments.patientId, patients.id)).innerJoin(users, eq(appointments.dentistId, users.id))
        .where(and(eq(appointments.clinicId, clinicId), eq(patients.clinicId, clinicId), gte(appointments.startAt, start), lt(appointments.startAt, end), eq(patients.status, "active"), isNull(patients.deletedAt), isNull(appointments.deletedAt)))
        .orderBy(appointments.startAt);
      }
    case "staff.getSchedule": {
      const ids = request.input.doctorId ? [request.input.doctorId] : (await db.select({ id: users.id }).from(users).innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active"))).where(and(eq(users.role, "doctor"), eq(users.isActive, true)))).map(({ id }) => id);
      return Promise.all(ids.map(async (id) => {
        const [doctor] = await db.select({ id: users.id, fullName: users.fullName }).from(users).innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active"))).where(and(eq(users.id, id), eq(users.role, "doctor"), eq(users.isActive, true))).limit(1);
        if (!doctor) return null;
        const [settings, workingDays, weeklyAbsences, timeOff] = await Promise.all([
          db.select({ slotDurationMinutes: doctorScheduleSettings.slotDurationMinutes, defaultStartTime: doctorScheduleSettings.defaultStartTime }).from(doctorScheduleSettings).where(and(eq(doctorScheduleSettings.doctorId, id), eq(doctorScheduleSettings.clinicId, clinicId))).limit(1),
          db.select({ dayOfWeek: doctorWorkingDays.dayOfWeek, startTime: doctorWorkingDays.startTime, endTime: doctorWorkingDays.endTime }).from(doctorWorkingDays).where(and(eq(doctorWorkingDays.doctorId, id), eq(doctorWorkingDays.clinicId, clinicId))).orderBy(doctorWorkingDays.dayOfWeek),
          db.select({ dayOfWeek: doctorWeeklyAbsences.dayOfWeek, startTime: doctorWeeklyAbsences.startTime, endTime: doctorWeeklyAbsences.endTime }).from(doctorWeeklyAbsences).where(and(eq(doctorWeeklyAbsences.doctorId, id), eq(doctorWeeklyAbsences.clinicId, clinicId))).orderBy(doctorWeeklyAbsences.dayOfWeek),
          db.select({ startsAt: doctorTimeOff.startsAt, endsAt: doctorTimeOff.endsAt, reason: doctorTimeOff.reason }).from(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, id), eq(doctorTimeOff.clinicId, clinicId))).orderBy(doctorTimeOff.startsAt),
        ]);
        return { doctor, settings: settings[0] ?? { slotDurationMinutes: 90, defaultStartTime: "10:00" }, workingDays, weeklyAbsences, timeOff };
      }));
    }
    case "staff.findAvailableSlots":
    case "patient.findAvailableSlots": {
      const { getAvailableSlotsForDoctor } = await import("@/lib/queries/availability");
      const from = new Date(request.input.from);
      const to = new Date(request.input.to);
      const selectedIds = request.input.doctorId ? [request.input.doctorId]
        : (await db.select({ id: users.id }).from(users).innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active"))).where(and(eq(users.role, "doctor"), eq(users.isActive, true)))).map(({ id }) => id);
      return Promise.all(selectedIds.map(async (doctorId) => ({ doctorId, slots: await getAvailableSlotsForDoctor(doctorId, from, to, clinicId) })));
    }
  }
}

export function createAssistantReadToolExecutor(dependencies: AssistantReadDataSource & { audit: (event: AssistantAuditEvent) => Promise<void> }) {
  return async function execute(context: AssistantToolContext, tool: AssistantToolName, rawInput: unknown): Promise<AssistantToolResult<unknown>> {
    if (!safeActor(context?.actor)) return { ok: false, code: "unauthorized" };
    const actor = context.actor;
    const audit = async (outcome: AssistantAuditEvent["outcome"], targetId?: number) => dependencies.audit({ actor, tool, outcome, ...(targetId ? { targetId } : {}) });
    if (!isAssistantToolAllowed(actor.kind === "patient" ? "patient" : actor.role, tool)) {
      try { await audit("forbidden"); } catch { return { ok: false, code: "unavailable" }; }
      return { ok: false, code: "forbidden" };
    }
    if (!staffReadTools.has(tool as AssistantReadToolName) && !["patient.getTreatmentProgress", "patient.getDentalChart", "patient.findAvailableSlots"].includes(tool)) {
      try { await audit("forbidden"); } catch { return { ok: false, code: "unavailable" }; }
      return { ok: false, code: "forbidden" };
    }
    const input = validate(tool as AssistantReadToolName, rawInput);
    if (!input) {
      try { await audit("invalid_input"); } catch { return { ok: false, code: "unavailable" }; }
      return { ok: false, code: "invalid_input" };
    }
    const targetId = getTargetId(input) ?? (actor.kind === "patient" ? actor.patientId : undefined);
    try {
      const data = await dependencies.read(input, actor);
      if (data == null) {
        await audit("not_found", targetId);
        return { ok: false, code: "not_found" };
      }
      await audit("ok", targetId);
      return { ok: true, data: sanitize(JSON.parse(JSON.stringify(data))) };
    } catch {
      try { await audit("unavailable", targetId); } catch { /* fail closed without exposing query errors */ }
      return { ok: false, code: "unavailable" };
    }
  };
}

const defaultExecutor = createAssistantReadToolExecutor({ read: defaultRead, audit: auditAssistantTool });

export function executeAssistantReadTool(context: AssistantToolContext, tool: AssistantToolName, input: unknown) {
  return defaultExecutor(context, tool, input);
}
