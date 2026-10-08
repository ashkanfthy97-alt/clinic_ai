import {reservePatientBooking,type BookingTx} from "@/lib/booking/reserve";
import {bookingHash} from "@/lib/booking/identity";
import {bookingDay} from "@/lib/booking/rules";
import { and, eq, gte, inArray, isNull } from "drizzle-orm";

import { auditLog, appointments, clinicMemberships, doctorTimeOff, doctorWeeklyAbsences, doctorWorkingDays, medicalHistories, patients, toothRecords, treatmentRecords, users } from "@/db/schema";
import { createAssistantConfirmationRepository, createAssistantConfirmationService } from "@/lib/assistant/confirmations";
import { isValidAppointmentWindow } from "@/lib/appointment-rules";
import { isAppointmentMutationAllowed } from "@/lib/appointment-mutation-policy";
import { clinicDayRange, toClinicDateTimeLocal } from "@/lib/clinic-time";
import { canEditDentalChart } from "@/lib/dental-chart-access";
import { toChartNumber } from "@/lib/dental-numbering";
import { toothStatusValues } from "@/lib/status";
import { isAssistantToolAllowed, type AssistantActor, type AssistantRole, type AssistantToolName, type AssistantWriteToolName } from "@/lib/assistant/policy";
import type { AssistantToolContext, AssistantToolResult } from "@/lib/assistant/tools/types";

type AssistantWritePreview = { before: unknown; after: unknown; summary: string };
type AssistantWriteProposal = { ok: true; confirmationId: string; expiresAt: Date; preview: AssistantWritePreview };
type AssistantWriteInput = Record<string, unknown>;
type WriteExecutor = typeof import("@/db").db;
type PreparedWrite = { payload: unknown; mutate: () => Promise<unknown> };
type AssistantWriteTool = AssistantWriteToolName;
type AssistantWriteAuditEvent = { actor: AssistantActor; tool: AssistantWriteTool | string; outcome: "proposed" | "confirmed" | "rejected" | "failed"; targetId?: number };

type AssistantWriteDependencies = {
  preview: (actor: AssistantActor, tool: AssistantWriteTool, input: AssistantWriteInput, transaction?: WriteExecutor) => Promise<AssistantWritePreview | null>;
  createConfirmation: (actor: AssistantActor, role: AssistantRole, tool: AssistantWriteTool, payload: unknown) => Promise<{ confirmationId: string; expiresAt: Date }>;
  executeConfirmed: (request: { actor: AssistantActor; confirmationId: string; role: AssistantRole; tool: AssistantWriteTool; input: AssistantWriteInput }, prepare: (transaction?: WriteExecutor) => Promise<PreparedWrite | null>) => Promise<unknown | null>;
  mutate: (actor: AssistantActor, tool: AssistantWriteTool, input: AssistantWriteInput, transaction?: unknown) => Promise<unknown>;
  audit: (event: AssistantWriteAuditEvent) => Promise<void>;
};

const staffWriteTools = new Set<AssistantWriteTool>([
  "staff.updatePatientProfile", "staff.updateMedicalHistory", "staff.updatePatientNote", "staff.updateDentalChart",
  "staff.createTreatment", "staff.updateTreatment", "staff.completeTreatment", "staff.createAppointment",
  "staff.updateAppointment", "staff.cancelAppointment", "staff.updateDoctorAvailability",
]);
const patientWriteTools = new Set<AssistantWriteTool>(["patient.bookAppointment"]);
const fdiNumbers = new Set([11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48]);
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function hasOnly(input: Record<string, unknown>, keys: readonly string[]) { return Object.keys(input).every((key) => keys.includes(key)); }
function id(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) > 0; }
function text(value: unknown, max: number, allowEmpty = true): value is string {
  return typeof value === "string" && value.trim().length <= max && (allowEmpty || value.trim().length > 0);
}
function futureDate(value: unknown, now: Date): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value) > now;
}
function validWorkingDays(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 7) return false;
  const days = new Set<number>();
  return value.every((item) => {
    if (!record(item) || !hasOnly(item, ["dayOfWeek", "startTime", "endTime"]) || !Number.isSafeInteger(item.dayOfWeek) || Number(item.dayOfWeek) < 0 || Number(item.dayOfWeek) > 6 || days.has(Number(item.dayOfWeek)) || typeof item.startTime !== "string" || !timePattern.test(item.startTime) || typeof item.endTime !== "string" || !timePattern.test(item.endTime) || item.endTime <= item.startTime) return false;
    days.add(Number(item.dayOfWeek));
    return true;
  });
}
function validWeeklyAbsences(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 70) return false;
  return value.every((item) => record(item) && hasOnly(item, ["dayOfWeek", "startTime", "endTime"]) && Number.isSafeInteger(item.dayOfWeek) && Number(item.dayOfWeek) >= 0 && Number(item.dayOfWeek) <= 6 && typeof item.startTime === "string" && timePattern.test(item.startTime) && typeof item.endTime === "string" && timePattern.test(item.endTime) && item.endTime > item.startTime);
}
function validTimeOff(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 100) return false;
  const periods = value as Array<Record<string, unknown>>;
  return periods.every((item) => hasOnly(item, ["startsAt", "endsAt", "reason"]) && typeof item.startsAt === "string" && Number.isFinite(Date.parse(item.startsAt)) && typeof item.endsAt === "string" && Date.parse(item.endsAt) > Date.parse(item.startsAt) && (item.reason === undefined || text(item.reason, 255))) && periods.every((item, index) => periods.every((other, otherIndex) => otherIndex <= index || Date.parse(String(item.endsAt)) <= Date.parse(String(other.startsAt)) || Date.parse(String(other.endsAt)) <= Date.parse(String(item.startsAt))));
}
function validSchedule(workingDays: unknown, weeklyAbsences: unknown): boolean {
  if (!validWorkingDays(workingDays) || !validWeeklyAbsences(weeklyAbsences)) return false;
  const days = new Map((workingDays as Array<{ dayOfWeek: number; startTime: string; endTime: string }>).map((day) => [day.dayOfWeek, day]));
  return (weeklyAbsences as Array<{ dayOfWeek: number; startTime: string; endTime: string }>).every((absence) => {
    const work = days.get(absence.dayOfWeek);
    return Boolean(work && absence.startTime >= work.startTime && absence.endTime <= work.endTime);
  });
}
function validBirthDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && parsed <= new Date();
}
function scheduleFitsBookings(bookings: Array<{ startAt: Date; endAt: Date }>, workingDays: Array<{ dayOfWeek: number; startTime: string; endTime: string }>, absences: Array<{ dayOfWeek: number; startTime: string; endTime: string }>, timeOff: Array<{ startsAt: Date; endsAt: Date }>): boolean {
  return bookings.every(({ startAt, endAt }) => {
    const localStart = toClinicDateTimeLocal(startAt);
    const localEnd = toClinicDateTimeLocal(endAt);
    const dayKey = localStart.slice(0, 10);
    const dayOfWeek = (new Date(`${dayKey}T00:00:00Z`).getUTCDay() + 1) % 7;
    const work = workingDays.find((day) => day.dayOfWeek === dayOfWeek);
    if (!work || localStart.slice(11, 16) < work.startTime.slice(0, 5) || localEnd.slice(11, 16) > work.endTime.slice(0, 5)) return false;
    if (absences.some((absence) => absence.dayOfWeek === dayOfWeek && localStart.slice(11, 16) < absence.endTime.slice(0, 5) && localEnd.slice(11, 16) > absence.startTime.slice(0, 5))) return false;
    return !timeOff.some((period) => startAt < period.endsAt && endAt > period.startsAt);
  });
}

function validateWrite(tool: AssistantWriteTool, raw: unknown, actor: AssistantActor, now: Date): AssistantWriteInput | null {
  if (!record(raw)) return null;
  switch (tool) {
    case "staff.updatePatientProfile": {
      const keys = ["patientId", "firstName", "lastName", "phone", "email", "address", "dateOfBirth", "gender", "emergencyContactName", "emergencyContactPhone"];
      if (!hasOnly(raw, keys) || !id(raw.patientId)) return null;
      const fields = keys.filter((key) => key !== "patientId" && raw[key] !== undefined);
      if (!fields.length) return null;
      if (fields.some((key) => !text(raw[key], key === "address" ? 2000 : key.startsWith("emergency") ? 120 : key === "email" ? 255 : 80))) return null;
      if (raw.phone !== undefined && !/^[+\d\s().-]{7,40}$/.test(String(raw.phone))) return null;
      if (raw.emergencyContactPhone !== undefined && raw.emergencyContactPhone !== "" && !/^[+\d\s().-]{7,40}$/.test(String(raw.emergencyContactPhone))) return null;
      if (raw.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw.email))) return null;
      if (raw.gender !== undefined && raw.gender !== "" && !["female", "male", "other"].includes(String(raw.gender))) return null;
      if (raw.dateOfBirth !== undefined && raw.dateOfBirth !== "" && !validBirthDate(raw.dateOfBirth)) return null;
      return { ...raw };
    }
    case "staff.updateMedicalHistory": {
      if (!hasOnly(raw, ["patientId", "allergies", "conditions", "medications", "alerts"]) || !id(raw.patientId)) return null;
      const fields = ["allergies", "conditions", "medications", "alerts"].filter((key) => raw[key] !== undefined);
      return fields.length && fields.every((key) => text(raw[key], key === "alerts" ? 1000 : 5000)) ? { ...raw } : null;
    }
    case "staff.updatePatientNote":
      return hasOnly(raw, ["patientId", "notes"]) && id(raw.patientId) && text(raw.notes, 5000) ? { ...raw } : null;
    case "staff.updateDentalChart":
      return hasOnly(raw, ["patientId", "fdiNumber", "status", "note"]) && id(raw.patientId) && fdiNumbers.has(Number(raw.fdiNumber)) && (toothStatusValues as readonly string[]).includes(String(raw.status)) && (raw.note === undefined || text(raw.note, 2000)) ? { ...raw, note: raw.note ?? "" } : null;
    case "staff.createTreatment":
    case "staff.completeTreatment":
      return hasOnly(raw, ["patientId", "dentistId", "procedure", "toothRef", "notes"]) && id(raw.patientId) && id(raw.dentistId) && text(raw.procedure, 255, false) && (raw.toothRef === undefined || raw.toothRef === null || fdiNumbers.has(Number(raw.toothRef))) && (raw.notes === undefined || text(raw.notes, 5000)) ? { ...raw, procedure: String(raw.procedure).trim() } : null;
    case "staff.updateTreatment":
      return hasOnly(raw, ["treatmentId", "procedure", "toothRef", "notes"]) && id(raw.treatmentId) && ["procedure", "toothRef", "notes"].some((key) => raw[key] !== undefined) && (raw.procedure === undefined || text(raw.procedure, 255, false)) && (raw.toothRef === undefined || raw.toothRef === null || fdiNumbers.has(Number(raw.toothRef))) && (raw.notes === undefined || text(raw.notes, 5000)) ? { ...raw } : null;
    case "staff.createAppointment":
      return hasOnly(raw, ["patientId", "dentistId", "startAt", "reason"]) && id(raw.patientId) && id(raw.dentistId) && futureDate(raw.startAt, now) && (raw.reason === undefined || text(raw.reason, 255)) ? { ...raw, reason: raw.reason ?? "", startAt: new Date(String(raw.startAt)).toISOString() } : null;
    case "staff.updateAppointment":
      return hasOnly(raw, ["appointmentId", "startAt", "reason"]) && id(raw.appointmentId) && ["startAt", "reason"].some((key) => raw[key] !== undefined) && (raw.startAt === undefined || futureDate(raw.startAt, now)) && (raw.reason === undefined || text(raw.reason, 255)) ? { ...raw, ...(raw.startAt ? { startAt: new Date(String(raw.startAt)).toISOString() } : {}) } : null;
    case "staff.cancelAppointment":
      return hasOnly(raw, ["appointmentId", "reason"]) && id(raw.appointmentId) && (raw.reason === undefined || text(raw.reason, 500)) ? { ...raw } : null;
    case "staff.updateDoctorAvailability":
      return hasOnly(raw, ["doctorId", "workingDays", "weeklyAbsences", "timeOff"]) && id(raw.doctorId) && validWorkingDays(raw.workingDays) && validSchedule(raw.workingDays, raw.weeklyAbsences) && (raw.timeOff === undefined || validTimeOff(raw.timeOff)) ? { ...raw } : null;
    case "patient.bookAppointment":
      if (actor.kind !== "patient" || !hasOnly(raw, ["dentistId", "startAt"]) || !id(raw.dentistId) || !futureDate(raw.startAt, now)) return null;
      return { dentistId: raw.dentistId, startAt: new Date(String(raw.startAt)).toISOString(), patientId: actor.patientId };
  }
}

function targetId(input: AssistantWriteInput): number | undefined {
  for (const key of ["patientId", "treatmentId", "appointmentId", "doctorId"]) if (id(input[key])) return Number(input[key]);
  return undefined;
}

function validActor(actor: unknown): actor is AssistantActor {
  return record(actor) && id(actor.clinicId) && (actor.kind === "staff" ? id(actor.userId) && (actor.role === "doctor" || actor.role === "receptionist") : actor.kind === "patient" && id(actor.patientId) && id(actor.patientAccountId));
}

function writeSummary(tool: AssistantWriteTool): string {
  const summaries: Record<AssistantWriteTool, string> = {
    "staff.updatePatientProfile": "به‌روزرسانی مشخصات بیمار",
    "staff.updateMedicalHistory": "به‌روزرسانی سابقهٔ پزشکی بیمار",
    "staff.updatePatientNote": "به‌روزرسانی یادداشت پرونده",
    "staff.updateDentalChart": "به‌روزرسانی چارت دندان",
    "staff.createTreatment": "ثبت درمان بیمار",
    "staff.updateTreatment": "ویرایش سابقهٔ درمان",
    "staff.completeTreatment": "ثبت تکمیل درمان",
    "staff.createAppointment": "رزرو نوبت بیمار",
    "staff.updateAppointment": "ویرایش نوبت بیمار",
    "staff.cancelAppointment": "لغو نوبت بیمار",
    "staff.updateDoctorAvailability": "به‌روزرسانی برنامهٔ کاری پزشک",
    "patient.bookAppointment": "رزرو نوبت شما",
  };
  return summaries[tool];
}

async function activePatient(executor: typeof import("@/db").db, patientId: number, clinicId: number) {
  return (await executor.select({ id: patients.id }).from(patients).where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1)).length > 0;
}

async function activeDoctor(executor: typeof import("@/db").db, doctorId: number, clinicId: number) {
  return (await executor.select({ id: users.id }).from(users)
    .innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.status, "active")))
    .where(and(eq(users.id, doctorId), eq(users.role, "doctor"), eq(users.isActive, true))).limit(1)).length > 0;
}

async function availableSlot(doctorId: number, startAt: Date, clinicId: number, executor?: Pick<WriteExecutor, "select">) {
  const [{ getAvailableSlotsForDoctor }, { findExactAvailableSlot }] = await Promise.all([
    import("@/lib/queries/availability"), import("@/lib/availability"),
  ]);
  const { start, end } = clinicDayRange(startAt);
  return findExactAvailableSlot(await getAvailableSlotsForDoctor(doctorId, start, end, clinicId, executor), startAt);
}

async function loadPreview(actor: AssistantActor, tool: AssistantWriteTool, input: AssistantWriteInput, transaction?: WriteExecutor): Promise<AssistantWritePreview | null> {
  const db = transaction ?? (await import("@/db")).db;
  const patientId = Number(input.patientId);
  let before: unknown = null;
  let after: unknown = { ...input };
  switch (tool) {
    case "staff.updatePatientProfile": {
      const [row] = await db.select({ id: patients.id, code: patients.code, firstName: patients.firstName, lastName: patients.lastName, phone: patients.phone, email: patients.email, address: patients.address, dateOfBirth: patients.dateOfBirth, gender: patients.gender, emergencyContactName: patients.emergencyContactName, emergencyContactPhone: patients.emergencyContactPhone }).from(patients).where(and(eq(patients.id, patientId), eq(patients.clinicId, actor.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
      if (!row) return null;
      before = row; after = { ...row, ...input }; break;
    }
    case "staff.updateMedicalHistory": {
      if (!(await activePatient(db, patientId, actor.clinicId))) return null;
      const [row] = await db.select({ allergies: medicalHistories.allergies, conditions: medicalHistories.conditions, medications: medicalHistories.medications, alerts: medicalHistories.alerts }).from(medicalHistories).where(and(eq(medicalHistories.patientId, patientId), eq(medicalHistories.clinicId, actor.clinicId))).limit(1);
      before = row ?? { allergies: null, conditions: null, medications: null, alerts: null }; after = { ...before as object, ...input }; break;
    }
    case "staff.updatePatientNote": {
      const [row] = await db.select({ id: patients.id, notes: patients.notes }).from(patients).where(and(eq(patients.id, patientId), eq(patients.clinicId, actor.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).limit(1);
      if (!row) return null;
      before = row; after = { ...row, notes: input.notes }; break;
    }
    case "staff.updateDentalChart": {
      if (!(await activePatient(db, patientId, actor.clinicId))) return null;
      const [row] = await db.select({ patientId: toothRecords.patientId, fdiNumber: toothRecords.fdiNumber, status: toothRecords.status, note: toothRecords.note }).from(toothRecords).where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, actor.clinicId), eq(toothRecords.fdiNumber, Number(input.fdiNumber)))).limit(1);
      before = row ?? { patientId, fdiNumber: input.fdiNumber, status: "healthy", note: null }; after = { ...before as object, ...input }; break;
    }
    case "staff.createTreatment":
    case "staff.completeTreatment": {
      if (!(await activePatient(db, patientId, actor.clinicId)) || !(await activeDoctor(db, Number(input.dentistId), actor.clinicId))) return null;
      const [dentist] = await db.select({ fullName: users.fullName }).from(users).innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, actor.clinicId), eq(clinicMemberships.status, "active"))).where(eq(users.id, Number(input.dentistId))).limit(1);
      after = { ...input, performedAt: null, performedAtLabel: "زمان ثبت: لحظهٔ تأیید نهایی", dentistName: dentist.fullName }; break;
    }
    case "staff.updateTreatment": {
      const [row] = await db.select({ id: treatmentRecords.id, patientId: treatmentRecords.patientId, performedAt: treatmentRecords.performedAt, procedure: treatmentRecords.procedure, toothRef: treatmentRecords.toothRef, notes: treatmentRecords.notes }).from(treatmentRecords).where(and(eq(treatmentRecords.id, Number(input.treatmentId)), eq(treatmentRecords.clinicId, actor.clinicId))).limit(1);
      if (!row || !(await activePatient(db, row.patientId, actor.clinicId))) return null;
      before = row; after = { ...row, ...input }; break;
    }
    case "staff.createAppointment":
    case "patient.bookAppointment": {
      const ownPatientId = actor.kind === "patient" ? actor.patientId : patientId;
      const doctorId = Number(input.dentistId);
      if (!(await activePatient(db, ownPatientId, actor.clinicId)) || !(await activeDoctor(db, doctorId, actor.clinicId))) return null;
      const slot = await availableSlot(doctorId, new Date(String(input.startAt)), actor.clinicId, db);
      if (!slot || !isValidAppointmentWindow(slot.startAt, slot.endAt, new Date())) return null;
      const [dentist] = await db.select({ fullName: users.fullName }).from(users).innerJoin(clinicMemberships, and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.clinicId, actor.clinicId), eq(clinicMemberships.status, "active"))).where(eq(users.id, doctorId)).limit(1);
      after = { patientId: ownPatientId, dentistId: doctorId, dentistName: dentist.fullName, startAt: slot.startAt, endAt: slot.endAt, reason: input.reason ?? null }; break;
    }
    case "staff.updateAppointment":
    case "staff.cancelAppointment": {
      const [row] = await db.select({ id: appointments.id, patientId: appointments.patientId, dentistId: appointments.dentistId, startAt: appointments.startAt, endAt: appointments.endAt, status: appointments.status, reason: appointments.reason, cancellationReason: appointments.cancellationReason }).from(appointments).where(and(eq(appointments.id, Number(input.appointmentId)), eq(appointments.clinicId, actor.clinicId), isNull(appointments.deletedAt))).limit(1);
      if (!row || !(await activePatient(db, row.patientId, actor.clinicId))) return null;
      if (!await isAppointmentMutationAllowed(db, row, tool === "staff.cancelAppointment" ? "cancel" : "reschedule")) return null;
      let nextWindow = {};
      if (tool === "staff.updateAppointment" && input.startAt !== undefined && new Date(String(input.startAt)).getTime() !== row.startAt.getTime()) {
        const slot = await availableSlot(row.dentistId, new Date(String(input.startAt)), actor.clinicId, db);
        if (!slot || !isValidAppointmentWindow(slot.startAt, slot.endAt, new Date())) return null;
        nextWindow = { startAt: slot.startAt, endAt: slot.endAt };
      }
      before = row; after = tool === "staff.cancelAppointment" ? { ...row, status: "cancelled", cancellationReason: input.reason ?? "لغو توسط دستیار" } : { ...row, ...input, ...nextWindow }; break;
    }
    case "staff.updateDoctorAvailability": {
      const doctorId = Number(input.doctorId);
      if (!(await activeDoctor(db, doctorId, actor.clinicId))) return null;
      const [workingDays, weeklyAbsences, timeOff] = await Promise.all([
        db.select({ dayOfWeek: doctorWorkingDays.dayOfWeek, startTime: doctorWorkingDays.startTime, endTime: doctorWorkingDays.endTime }).from(doctorWorkingDays).where(and(eq(doctorWorkingDays.doctorId, doctorId), eq(doctorWorkingDays.clinicId, actor.clinicId))).orderBy(doctorWorkingDays.dayOfWeek),
        db.select({ dayOfWeek: doctorWeeklyAbsences.dayOfWeek, startTime: doctorWeeklyAbsences.startTime, endTime: doctorWeeklyAbsences.endTime }).from(doctorWeeklyAbsences).where(and(eq(doctorWeeklyAbsences.doctorId, doctorId), eq(doctorWeeklyAbsences.clinicId, actor.clinicId))).orderBy(doctorWeeklyAbsences.dayOfWeek),
        db.select({ startsAt: doctorTimeOff.startsAt, endsAt: doctorTimeOff.endsAt, reason: doctorTimeOff.reason }).from(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, doctorId), eq(doctorTimeOff.clinicId, actor.clinicId))).orderBy(doctorTimeOff.startsAt),
      ]);
      const nextAbsences = input.weeklyAbsences as typeof weeklyAbsences;
      const nextTimeOff = Array.isArray(input.timeOff) ? input.timeOff.map((period) => ({ startsAt: new Date(String((period as Record<string, unknown>).startsAt)), endsAt: new Date(String((period as Record<string, unknown>).endsAt)) })) : timeOff;
      const bookings = await db.select({ startAt: appointments.startAt, endAt: appointments.endAt }).from(appointments).where(and(eq(appointments.dentistId, doctorId), eq(appointments.clinicId, actor.clinicId), inArray(appointments.status, ["scheduled", "confirmed"]), isNull(appointments.deletedAt), gte(appointments.endAt, new Date())));
      if (!scheduleFitsBookings(bookings, input.workingDays as typeof workingDays, nextAbsences, nextTimeOff)) return null;
      before = { workingDays, weeklyAbsences, timeOff }; after = { workingDays: input.workingDays, weeklyAbsences: nextAbsences, timeOff: nextTimeOff }; break;
    }
  }
  return { before, after, summary: writeSummary(tool) };
}

async function applyMutation(transaction: unknown, actor: AssistantActor, tool: AssistantWriteTool, input: AssistantWriteInput): Promise<unknown | null> {
  const tx = transaction as typeof import("@/db").db;
  const patientId = Number(input.patientId);
  let entity = "assistant_tool";
  let entityId = "";
  let action = `assistant.${tool}`;
  const changedFields = Object.keys(input).filter((key) => !["patientId", "treatmentId", "appointmentId", "doctorId", "dentistId"].includes(key));
  switch (tool) {
    case "staff.updatePatientProfile": {
      const values: Record<string, unknown> = { ...input };
      delete values.patientId;
      if (typeof values.dateOfBirth === "string") values.dateOfBirth = values.dateOfBirth ? new Date(`${values.dateOfBirth}T12:00:00.000Z`) : null;
      const [row] = await tx.update(patients).set(values).where(and(eq(patients.id, patientId), eq(patients.clinicId, actor.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).returning({ id: patients.id });
      if (!row) return null;
      entity = "patients"; entityId = String(row.id); break;
    }
    case "staff.updateMedicalHistory": {
      if (!(await activePatient(tx, patientId, actor.clinicId))) return null;
      const values = { allergies: input.allergies, conditions: input.conditions, medications: input.medications, alerts: input.alerts };
      const clean = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
      const [row] = await tx.insert(medicalHistories).values({ clinicId: actor.clinicId, patientId, ...clean }).onConflictDoUpdate({ target: medicalHistories.patientId, set: { ...clean, clinicId: actor.clinicId } }).returning({ patientId: medicalHistories.patientId });
      entity = "medical_histories"; entityId = String(row.patientId); break;
    }
    case "staff.updatePatientNote": {
      const [row] = await tx.update(patients).set({ notes: String(input.notes).trim() || null }).where(and(eq(patients.id, patientId), eq(patients.clinicId, actor.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).returning({ id: patients.id });
      if (!row) return null;
      entity = "patients"; entityId = String(row.id); break;
    }
    case "staff.updateDentalChart": {
      if (actor.kind !== "staff" || !canEditDentalChart(actor.role) || !(await activePatient(tx, patientId, actor.clinicId))) return null;
      const fdiNumber = Number(input.fdiNumber);
      if (toChartNumber(fdiNumber) === null) return null;
      const [row] = await tx.insert(toothRecords).values({ clinicId: actor.clinicId, patientId, fdiNumber, status: String(input.status) as typeof toothRecords.$inferInsert.status, note: String(input.note).trim() || null, updatedAt: new Date() }).onConflictDoUpdate({ target: [toothRecords.patientId, toothRecords.fdiNumber], set: { clinicId: actor.clinicId, status: String(input.status) as typeof toothRecords.$inferInsert.status, note: String(input.note).trim() || null, updatedAt: new Date() } }).returning({ id: toothRecords.id });
      entity = "tooth_records"; entityId = String(row.id); break;
    }
    case "staff.createTreatment":
    case "staff.completeTreatment": {
      const dentistId = Number(input.dentistId);
      if (!(await activePatient(tx, patientId, actor.clinicId)) || !(await activeDoctor(tx, dentistId, actor.clinicId))) return null;
      const [row] = await tx.insert(treatmentRecords).values({ clinicId: actor.clinicId, patientId, dentistId, procedure: String(input.procedure).trim(), toothRef: input.toothRef == null ? null : Number(input.toothRef), notes: typeof input.notes === "string" && input.notes.trim() ? input.notes.trim() : null, performedAt: new Date() }).returning({ id: treatmentRecords.id });
      entity = "treatment_records"; entityId = String(row.id); action = tool === "staff.completeTreatment" ? "treatment.complete" : "assistant.staff.createTreatment"; break;
    }
    case "staff.updateTreatment": {
      const treatmentId = Number(input.treatmentId);
      const [current] = await tx.select({ id: treatmentRecords.id, patientId: treatmentRecords.patientId }).from(treatmentRecords).where(and(eq(treatmentRecords.id, treatmentId), eq(treatmentRecords.clinicId, actor.clinicId))).for("update").limit(1);
      if (!current || !(await activePatient(tx, current.patientId, actor.clinicId))) return null;
      const values = { ...(input.procedure !== undefined ? { procedure: String(input.procedure).trim() } : {}), ...(input.toothRef !== undefined ? { toothRef: input.toothRef === null ? null : Number(input.toothRef) } : {}), ...(input.notes !== undefined ? { notes: String(input.notes).trim() || null } : {}) };
      const [row] = await tx.update(treatmentRecords).set(values).where(and(eq(treatmentRecords.id, treatmentId), eq(treatmentRecords.clinicId, actor.clinicId))).returning({ id: treatmentRecords.id });
      if (!row) return null;
      entity = "treatment_records"; entityId = String(row.id); break;
    }
    case "staff.createAppointment":
    case "patient.bookAppointment": {
      if(actor.kind==="patient"){
        const [patient]=await tx.select({phone:patients.phone}).from(patients).where(and(eq(patients.id,actor.patientId),eq(patients.clinicId,actor.clinicId))).limit(1);
        if(!patient?.phone)return null;
        const outcome=await reservePatientBooking({clinicId:actor.clinicId,patientId:actor.patientId,patientAccountId:actor.patientAccountId,phone:patient.phone,device:actor.bookingDevice??"account:"+actor.patientAccountId,dentistId:Number(input.dentistId),startAt:new Date(String(input.startAt)),requestId:bookingHash("assistant:"+actor.patientId+":"+input.dentistId+":"+input.startAt+":"+bookingDay()),reason:typeof input.reason==="string"?input.reason:undefined},tx as unknown as BookingTx);
        return outcome.ok?{id:outcome.appointmentId,appointmentId:outcome.appointmentId}:null;
      }
      const ownPatientId = patientId;
      const dentistId = Number(input.dentistId);
      const [patient] = await tx.select({ id: patients.id }).from(patients).where(and(eq(patients.id, ownPatientId), eq(patients.clinicId, actor.clinicId), eq(patients.status, "active"), isNull(patients.deletedAt))).for("update").limit(1);
      if (!patient || !(await activeDoctor(tx, dentistId, actor.clinicId))) return null;
      await tx.select({ id: users.id }).from(users).where(eq(users.id, dentistId)).for("update").limit(1);
      const slot = await availableSlot(dentistId, new Date(String(input.startAt)), actor.clinicId, tx);
      if (!slot || !isValidAppointmentWindow(slot.startAt, slot.endAt, new Date())) return null;
      const [row] = await tx.insert(appointments).values({ clinicId: actor.clinicId, patientId: ownPatientId, dentistId, startAt: slot.startAt, endAt: slot.endAt, reason: typeof input.reason === "string" && input.reason.trim() ? input.reason.trim() : null }).returning({ id: appointments.id });
      entity = "appointments"; entityId = String(row.id); action = "assistant.staff.createAppointment"; break;
    }
    case "staff.updateAppointment": {
      const appointmentId = Number(input.appointmentId);
      const [current] = await tx.select({ id: appointments.id, patientId: appointments.patientId, dentistId: appointments.dentistId, startAt: appointments.startAt, status: appointments.status }).from(appointments).where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, actor.clinicId), isNull(appointments.deletedAt))).for("update").limit(1);
      if (!current || !(await activePatient(tx, current.patientId, actor.clinicId))) return null;
      if (!await isAppointmentMutationAllowed(tx, current, "reschedule")) return null;
      const values: Record<string, unknown> = {};
      if (input.reason !== undefined) values.reason = String(input.reason).trim() || null;
      if (input.startAt !== undefined) {
        const requested = new Date(String(input.startAt));
        if (requested.getTime() !== current.startAt.getTime()) {
          await tx.select({ id: users.id }).from(users).where(eq(users.id, current.dentistId)).for("update").limit(1);
          const slot = await availableSlot(current.dentistId, requested, actor.clinicId, tx);
          if (!slot || !isValidAppointmentWindow(slot.startAt, slot.endAt, new Date())) return null;
          values.startAt = slot.startAt; values.endAt = slot.endAt;
        }
      }
      const [row] = await tx.update(appointments).set(values).where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, actor.clinicId))).returning({ id: appointments.id });
      if (!row) return null;
      entity = "appointments"; entityId = String(row.id); break;
    }
    case "staff.cancelAppointment": {
      const appointmentId = Number(input.appointmentId);
      const [current] = await tx.select({ id: appointments.id, patientId: appointments.patientId, startAt: appointments.startAt, status: appointments.status }).from(appointments).where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, actor.clinicId), isNull(appointments.deletedAt))).for("update").limit(1);
      if (!current || !(await activePatient(tx, current.patientId, actor.clinicId)) || !await isAppointmentMutationAllowed(tx, current, "cancel")) return null;
      const [row] = await tx.update(appointments).set({ status: "cancelled", cancelledAt: new Date(), cancellationReason: typeof input.reason === "string" && input.reason.trim() ? input.reason.trim() : "لغو توسط دستیار" }).where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, actor.clinicId))).returning({ id: appointments.id });
      if (!row) return null;
      entity = "appointments"; entityId = String(row.id); break;
    }
    case "staff.updateDoctorAvailability": {
      const doctorId = Number(input.doctorId);
      if (!(await activeDoctor(tx, doctorId, actor.clinicId))) return null;
      await tx.select({ id: users.id }).from(users).where(eq(users.id, doctorId)).for("update").limit(1);
      const currentTimeOff = Array.isArray(input.timeOff) ? input.timeOff.map((period) => ({ startsAt: new Date(String((period as Record<string, unknown>).startsAt)), endsAt: new Date(String((period as Record<string, unknown>).endsAt)) })) : await tx.select({ startsAt: doctorTimeOff.startsAt, endsAt: doctorTimeOff.endsAt }).from(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, doctorId), eq(doctorTimeOff.clinicId, actor.clinicId)));
      const bookings = await tx.select({ startAt: appointments.startAt, endAt: appointments.endAt }).from(appointments).where(and(eq(appointments.dentistId, doctorId), eq(appointments.clinicId, actor.clinicId), inArray(appointments.status, ["scheduled", "confirmed"]), isNull(appointments.deletedAt), gte(appointments.endAt, new Date())));
      if (!scheduleFitsBookings(bookings, input.workingDays as Array<{ dayOfWeek: number; startTime: string; endTime: string }>, input.weeklyAbsences as Array<{ dayOfWeek: number; startTime: string; endTime: string }>, currentTimeOff)) return null;
      await tx.delete(doctorWorkingDays).where(and(eq(doctorWorkingDays.doctorId, doctorId), eq(doctorWorkingDays.clinicId, actor.clinicId)));
      if (Array.isArray(input.workingDays) && input.workingDays.length) await tx.insert(doctorWorkingDays).values(input.workingDays.map((day) => ({ clinicId: actor.clinicId, doctorId, dayOfWeek: Number((day as Record<string, unknown>).dayOfWeek), startTime: String((day as Record<string, unknown>).startTime), endTime: String((day as Record<string, unknown>).endTime) })));
      await tx.delete(doctorWeeklyAbsences).where(and(eq(doctorWeeklyAbsences.doctorId, doctorId), eq(doctorWeeklyAbsences.clinicId, actor.clinicId)));
      if (Array.isArray(input.weeklyAbsences) && input.weeklyAbsences.length) await tx.insert(doctorWeeklyAbsences).values(input.weeklyAbsences.map((day) => ({ clinicId: actor.clinicId, doctorId, dayOfWeek: Number((day as Record<string, unknown>).dayOfWeek), startTime: String((day as Record<string, unknown>).startTime), endTime: String((day as Record<string, unknown>).endTime) })));
      if (Array.isArray(input.timeOff)) {
        await tx.delete(doctorTimeOff).where(and(eq(doctorTimeOff.doctorId, doctorId), eq(doctorTimeOff.clinicId, actor.clinicId)));
        if (input.timeOff.length) await tx.insert(doctorTimeOff).values(input.timeOff.map((period) => ({ clinicId: actor.clinicId, doctorId, startsAt: new Date(String((period as Record<string, unknown>).startsAt)), endsAt: new Date(String((period as Record<string, unknown>).endsAt)), reason: typeof (period as Record<string, unknown>).reason === "string" ? String((period as Record<string, unknown>).reason) : null })));
      }
      entity = "users"; entityId = String(doctorId); break;
    }
  }
  const actorId = actor.kind === "staff" ? actor.userId : null;
  const patientAccountId = actor.kind === "patient" ? actor.patientAccountId : null;
  await tx.insert(auditLog).values({ clinicId: actor.clinicId, actorId, patientAccountId, action, entity, entityId, diff: JSON.stringify({ tool, role: actor.kind === "patient" ? "patient" : actor.role, outcome: "confirmed", changedFields }) });
  return { action, entityId };
}

async function auditWriteEvent(event: AssistantWriteAuditEvent): Promise<void> {
  const { db } = await import("@/db");
  await db.insert(auditLog).values({
    clinicId: event.actor.clinicId,
    actorId: event.actor.kind === "staff" ? event.actor.userId : null,
    patientAccountId: event.actor.kind === "patient" ? event.actor.patientAccountId : null,
    action: `assistant.write.${event.outcome}`,
    entity: "assistant_tool",
    entityId: event.targetId ? `${event.tool}:${event.targetId}`.slice(0, 60) : event.tool.slice(0, 60),
    diff: JSON.stringify({ role: event.actor.kind === "patient" ? "patient" : event.actor.role, tool: event.tool, outcome: event.outcome }),
  });
}

/** Lock order matches staff booking: doctor, appointment, patient, clinical child.
 * Serializable isolation also rejects concurrent changes/phantoms from older UI writers.
 */
async function lockWriteTargets(tx: WriteExecutor, actor: AssistantActor, tool: AssistantWriteTool, input: AssistantWriteInput) {
  // Common patient reservation locks quotas before patient/doctor rows.
  if(actor.kind==="patient"&&tool==="patient.bookAppointment")return;
  let doctorId = Number(input.doctorId ?? input.dentistId);
  let patientId = actor.kind === "patient" ? actor.patientId : Number(input.patientId);
  if (id(input.appointmentId)) {
    const [row] = await tx.select({ dentistId: appointments.dentistId, patientId: appointments.patientId }).from(appointments).where(and(eq(appointments.id, Number(input.appointmentId)), eq(appointments.clinicId, actor.clinicId))).limit(1);
    if (row) { doctorId = row.dentistId; patientId = row.patientId; }
  }
  if (id(input.treatmentId)) {
    const [row] = await tx.select({ patientId: treatmentRecords.patientId }).from(treatmentRecords).where(and(eq(treatmentRecords.id, Number(input.treatmentId)), eq(treatmentRecords.clinicId, actor.clinicId))).limit(1);
    if (row) patientId = row.patientId;
  }
  if (id(doctorId)) await tx.select({ id: users.id }).from(users).where(eq(users.id, doctorId)).for("update").limit(1);
  if (id(input.appointmentId)) await tx.select({ id: appointments.id }).from(appointments).where(and(eq(appointments.id, Number(input.appointmentId)), eq(appointments.clinicId, actor.clinicId))).for("update").limit(1);
  if (id(patientId)) await tx.select({ id: patients.id }).from(patients).where(and(eq(patients.id, patientId), eq(patients.clinicId, actor.clinicId))).for("update").limit(1);
  if (tool === "staff.updateMedicalHistory") await tx.select({ id: medicalHistories.id }).from(medicalHistories).where(and(eq(medicalHistories.patientId, patientId), eq(medicalHistories.clinicId, actor.clinicId))).for("update");
  if (tool === "staff.updateDentalChart") await tx.select({ id: toothRecords.id }).from(toothRecords).where(and(eq(toothRecords.patientId, patientId), eq(toothRecords.clinicId, actor.clinicId), eq(toothRecords.fdiNumber, Number(input.fdiNumber)))).for("update");
  if (id(input.treatmentId)) await tx.select({ id: treatmentRecords.id }).from(treatmentRecords).where(and(eq(treatmentRecords.id, Number(input.treatmentId)), eq(treatmentRecords.clinicId, actor.clinicId))).for("update").limit(1);
}

function defaultWriteTools() {
  return createAssistantWriteTools({
    preview: loadPreview,
    createConfirmation: async (actor, role, tool, payload) => {
      const { createAssistantConfirmation } = await import("@/lib/assistant/confirmations");
      return createAssistantConfirmation(actor, role, tool, payload);
    },
    executeConfirmed: async ({ actor, confirmationId, tool, input }, prepare) => {
      const { db } = await import("@/db");
      return db.transaction(async (transaction) => {
        await lockWriteTargets(transaction as unknown as WriteExecutor, actor, tool, input);
        const prepared = await prepare(transaction as unknown as WriteExecutor);
        if (!prepared) return null;
        const repository = createAssistantConfirmationRepository(transaction as unknown as typeof import("@/db").db);
        const service = createAssistantConfirmationService(repository);
        const consumed = await service.consume(actor, confirmationId, tool, prepared.payload);
        if (!consumed) return null;
        const result = await prepared.mutate();
        if (result === null) throw new Error("Confirmed mutation did not apply");
        return result;
      }, { isolationLevel: "serializable" });
    },
    mutate: (actor, tool, input, transaction) => applyMutation(transaction, actor, tool, input),
    audit: auditWriteEvent,
  });
}

export async function proposeAssistantWrite(context: AssistantToolContext, tool: AssistantToolName, input: unknown) {
  return defaultWriteTools().propose(context, tool, input);
}

export async function confirmAssistantWrite(context: AssistantToolContext, confirmationId: string, tool: AssistantToolName, input: unknown): Promise<AssistantToolResult<unknown>> {
  return defaultWriteTools().confirm(context, confirmationId, tool, input);
}

export async function cancelAssistantWrite(context: AssistantToolContext, confirmationId: string): Promise<AssistantToolResult<{ cancelled: boolean }>> {
  if (!validActor(context?.actor)) return { ok: false, code: "unauthorized" };
  try {
    const { cancelAssistantConfirmation } = await import("@/lib/assistant/confirmations");
    const cancelled = await cancelAssistantConfirmation(context.actor, confirmationId);
    if (cancelled) await auditWriteEvent({ actor: context.actor, tool: "assistant.cancelProposal", outcome: "rejected" });
    return { ok: true, data: { cancelled } };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

export function createAssistantWriteTools(dependencies: AssistantWriteDependencies, options: { now?: () => Date } = {}) {
  return {
    async propose(context: AssistantToolContext, tool: AssistantToolName, rawInput: unknown): Promise<AssistantWriteProposal | AssistantToolResult<never>> {
      if (!validActor(context?.actor)) return { ok: false, code: "unauthorized" };
      const actor = context.actor;
      const role: AssistantRole = actor.kind === "patient" ? "patient" : actor.role;
      if (!isAssistantToolAllowed(role, tool) || (!staffWriteTools.has(tool as AssistantWriteTool) && !patientWriteTools.has(tool as AssistantWriteTool))) {
        try { await dependencies.audit({ actor, tool, outcome: "rejected" }); } catch { return { ok: false, code: "unavailable" }; }
        return { ok: false, code: "forbidden" };
      }
      const input = validateWrite(tool as AssistantWriteTool, rawInput, actor, options.now?.() ?? new Date());
      if (!input) {
        try { await dependencies.audit({ actor, tool, outcome: "rejected" }); } catch { return { ok: false, code: "unavailable" }; }
        return { ok: false, code: "invalid_input" };
      }
      try {
        const preview = await dependencies.preview(actor, tool as AssistantWriteTool, input);
        if (!preview) {
          await dependencies.audit({ actor, tool, outcome: "failed", ...(targetId(input) ? { targetId: targetId(input) } : {}) });
          return { ok: false, code: "not_found" };
        }
        const confirmation = await dependencies.createConfirmation(actor, role, tool as AssistantWriteTool, { input, preview });
        await dependencies.audit({ actor, tool, outcome: "proposed", ...(targetId(input) ? { targetId: targetId(input) } : {}) });
        return { ok: true, ...confirmation, preview };
      } catch {
        try { await dependencies.audit({ actor, tool, outcome: "failed", ...(targetId(input) ? { targetId: targetId(input) } : {}) }); } catch { /* hide infrastructure details */ }
        return { ok: false, code: "unavailable" };
      }
    },

    async confirm(context: AssistantToolContext, confirmationId: string, tool: AssistantToolName, rawInput: unknown): Promise<AssistantToolResult<unknown>> {
      if (!validActor(context?.actor)) return { ok: false, code: "unauthorized" };
      const actor = context.actor;
      const role: AssistantRole = actor.kind === "patient" ? "patient" : actor.role;
      if (!isAssistantToolAllowed(role, tool) || (!staffWriteTools.has(tool as AssistantWriteTool) && !patientWriteTools.has(tool as AssistantWriteTool))) return { ok: false, code: "forbidden" };
      const input = validateWrite(tool as AssistantWriteTool, rawInput, actor, options.now?.() ?? new Date());
      if (!input) return { ok: false, code: "invalid_input" };
      try {
        const result = await dependencies.executeConfirmed({ actor, confirmationId, role, tool: tool as AssistantWriteTool, input }, async (transaction) => {
          const preview = await dependencies.preview(actor, tool as AssistantWriteTool, input, transaction);
          if (!preview) return null;
          return { payload: { input, preview }, mutate: () => dependencies.mutate(actor, tool as AssistantWriteTool, input, transaction) };
        });
        if (result === null) {
          await dependencies.audit({ actor, tool, outcome: "rejected", ...(targetId(input) ? { targetId: targetId(input) } : {}) });
          return { ok: false, code: "forbidden" };
        }
        // Successful mutations write their audit row inside the same transaction as
        // confirmation consumption. A second post-commit audit could fail after the
        // mutation is durable and incorrectly tell the caller that it did not happen.
        return { ok: true, data: result };
      } catch {
        try { await dependencies.audit({ actor, tool, outcome: "failed", ...(targetId(input) ? { targetId: targetId(input) } : {}) }); } catch { /* hide infrastructure details */ }
        return { ok: false, code: "unavailable" };
      }
    },
  };
}
