import "server-only";
import { isUuid } from "@/lib/http";
import { normalizeDentalChart, type DentalChartModel, type DentalToothRecord } from "@/lib/dental/chart-model";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, auditEvents, clinicPractitioners, clinicalNoteRevisions, clinicalNotes, dentalCharts, patientIdentities, clinics } from "@/db/schema";
import { verifiedClinicalPractitioner } from "./verified-practitioner";
import { requireClinicalAccess, type ClinicalActor, type ClinicalAuthorization } from "./access";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";

export type ClinicalTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function encryptionKey(): Buffer {
  const configured = process.env.CLINICAL_RECORD_ENCRYPTION_KEY;
  if (!configured || !/^[a-f\d]{64}$/i.test(configured)) throw new Error("Clinical records unavailable");
  return Buffer.from(configured, "hex");
}
export function encryptClinicalValue(value: string): string {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}
export function decryptClinicalValue(value: string): string {
  const [version, iv, tag, ciphertext] = value.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("Clinical records unavailable");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
const encrypt = encryptClinicalValue;
const decrypt = decryptClinicalValue;
function boundedBody(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 12000) throw new Error("Invalid clinical note");
  return value.trim();
}
const validateTeeth = normalizeDentalChart;
export type DentalChart = DentalChartModel;

type NoteInput = { patientId: string; clinicId: string; appointmentId: string; specialty: string; body: string };
async function assertEncounter(connection: Pick<typeof db, "select">, auth: ClinicalAuthorization, appointmentId: string) {
  if (!auth.practitionerId || !auth.actorUserId || auth.appointmentId !== appointmentId) throw new AuthorizationError();
  const [encounter] = await connection.select({ id: appointments.id, practitionerId: appointments.practitionerId })
    .from(appointments).where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, auth.clinicId), eq(appointments.patientId, auth.patientId), eq(appointments.practitionerId, auth.practitionerId), inArray(appointments.status, ["confirmed", "arrived", "completed"]))).for("update").limit(1);
  if (!encounter) throw new AuthorizationError();
}
async function addSafeAudit(connection: Pick<typeof db, "insert">, auth: ClinicalAuthorization, action: string, targetId: string, revision?: number) {
  await connection.insert(auditEvents).values({
    actorUserId: auth.actorUserId, clinicId: auth.clinicId, action, targetType: "clinical_note", targetId,
    metadata: revision ? { revision } : {},
  });
}

export async function createClinicalNote(actor: ClinicalActor, input: NoteInput) {
  const body = boundedBody(input.body);
  return db.transaction((tx) => createClinicalNoteInTransaction(actor, { ...input, body }, tx));
}

export async function createClinicalNoteInTransaction(actor: ClinicalActor, input: NoteInput, tx: ClinicalTx) {
  const body = boundedBody(input.body);
  const auth = await requireClinicalAccess(actor, input.patientId, input.clinicId, "write_note", tx, true, { appointmentId: input.appointmentId, lock: true });
  if (input.specialty !== auth.specialty) throw new AuthorizationError();
  await assertEncounter(tx, auth, input.appointmentId);
  const [note] = await tx.insert(clinicalNotes).values({
    clinicId: auth.clinicId, patientId: auth.patientId, appointmentId: input.appointmentId,
    practitionerId: auth.practitionerId!, specialty: auth.specialty!,
  }).returning({ id: clinicalNotes.id });
  await tx.insert(clinicalNoteRevisions).values({ noteId: note.id, revision: 1, contentCiphertext: encrypt(body), actorUserId: auth.actorUserId! });
  await addSafeAudit(tx, auth, "clinical.note.created", note.id, 1);
  return { id: note.id, appointmentId: input.appointmentId, revision: 1 };
}

export async function appendClinicalNoteRevision(actor: ClinicalActor, input: { patientId: string; clinicId: string; noteId: string; body: string }) {
  const body = boundedBody(input.body);
  return db.transaction(async (tx) => {
    const [existingNote] = await tx.select({ id: clinicalNotes.id, appointmentId: clinicalNotes.appointmentId })
      .from(clinicalNotes).where(and(eq(clinicalNotes.id, input.noteId), eq(clinicalNotes.patientId, input.patientId), eq(clinicalNotes.clinicId, input.clinicId))).limit(1);
    if (!existingNote) throw new AuthorizationError();
    const auth = await requireClinicalAccess(actor, input.patientId, input.clinicId, "write_note", tx, true, { appointmentId: existingNote.appointmentId, lock: true });
    const [note] = await tx.select({ id: clinicalNotes.id, appointmentId: clinicalNotes.appointmentId, practitionerId: clinicalNotes.practitionerId, specialty: clinicalNotes.specialty })
      .from(clinicalNotes).where(and(eq(clinicalNotes.id, input.noteId), eq(clinicalNotes.patientId, auth.patientId), eq(clinicalNotes.clinicId, auth.clinicId))).for("update").limit(1);
    if (!note || note.appointmentId !== auth.appointmentId || note.practitionerId !== auth.practitionerId || note.specialty !== auth.specialty) throw new AuthorizationError();
    await assertEncounter(tx, auth, note.appointmentId);
    const [latest] = await tx.select({ revision: clinicalNoteRevisions.revision }).from(clinicalNoteRevisions)
      .where(eq(clinicalNoteRevisions.noteId, note.id)).orderBy(desc(clinicalNoteRevisions.revision)).limit(1);
    const revision = (latest?.revision ?? 0) + 1;
    await tx.insert(clinicalNoteRevisions).values({ noteId: note.id, revision, contentCiphertext: encrypt(body), actorUserId: auth.actorUserId! });
    await addSafeAudit(tx, auth, "clinical.note.revised", note.id, revision);
    return { id: note.id, revision };
  });
}

export async function getClinicalNotes(actor: ClinicalActor, patientId: string, clinicId: string, appointmentId?: string) {
  const auth = await requireClinicalAccess(actor, patientId, clinicId, "read_records", db, false, appointmentId ? { appointmentId, lock: false } : undefined);
  const notes = await db.select({ id: clinicalNotes.id, appointmentId: clinicalNotes.appointmentId, practitionerId: clinicalNotes.practitionerId, specialty: clinicalNotes.specialty, createdAt: clinicalNotes.createdAt })
    .from(clinicalNotes).where(and(eq(clinicalNotes.clinicId, auth.clinicId), eq(clinicalNotes.patientId, auth.patientId), ...(auth.actorUserId && auth.specialty ? [eq(clinicalNotes.specialty, auth.specialty)] : []), ...(appointmentId ? [eq(clinicalNotes.appointmentId, appointmentId)] : [])))
    .orderBy(desc(clinicalNotes.createdAt)).limit(50);
  const result = [];
  for (const note of notes) {
    if (auth.actorUserId && note.practitionerId !== auth.practitionerId) continue;
    const revisions = await db.select({ revision: clinicalNoteRevisions.revision, contentCiphertext: clinicalNoteRevisions.contentCiphertext, createdAt: clinicalNoteRevisions.createdAt })
      .from(clinicalNoteRevisions).where(eq(clinicalNoteRevisions.noteId, note.id)).orderBy(desc(clinicalNoteRevisions.revision)).limit(50);
    result.push({ ...note, revisions: revisions.map(({ contentCiphertext, ...revision }) => ({ ...revision, body: decrypt(contentCiphertext) })) });
  }
  return result;
}

export async function listDoctorClinicalAppointments(scope: AuthorizedClinicScope, filter: { patientId?: string; appointmentId?: string } = {}) {
  if (scope.role !== "doctor") throw new AuthorizationError();
  await assertClinicScope(scope, ["doctor"]);
  if ((filter.patientId && !isUuid(filter.patientId)) || (filter.appointmentId && !isUuid(filter.appointmentId))) return [];
  return db.select({ patientId: appointments.patientId, appointmentId: appointments.id, referenceCode: appointments.referenceCode, startsAt: appointments.startsAt, status: appointments.status, specialty: clinicPractitioners.specialty })
    .from(appointments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, appointments.clinicId))).innerJoin(clinics, eq(clinics.id, appointments.clinicId))
    .where(and(eq(appointments.clinicId, scope.clinicId), eq(clinicPractitioners.userId, scope.userId), verifiedClinicalPractitioner(), inArray(appointments.status, ["confirmed", "arrived", "completed"]), ...(filter.patientId ? [eq(appointments.patientId, filter.patientId)] : []), ...(filter.appointmentId ? [eq(appointments.id, filter.appointmentId)] : [])))
    .orderBy(desc(appointments.startsAt)).limit(100);
}

export async function saveDentalChart(actor: ClinicalActor, input: { patientId: string; clinicId: string; appointmentId: string; tooth?: DentalChart["teeth"][number]; record?: DentalToothRecord }) {
  if ((!input.tooth && !input.record) || (input.tooth && input.record)) throw new Error("Invalid dental chart");
  const tooth = input.tooth ? validateTeeth({ teeth: [input.tooth] }).teeth[0] : null;
  const record = input.record ? validateTeeth({ teeth: [], records: [{ ...input.record, updatedAt: new Date().toISOString() }] }).records[0] : null;
  return db.transaction(async (tx) => {
    const auth = await requireClinicalAccess(actor, input.patientId, input.clinicId, "write_dental_chart", tx, true, { appointmentId: input.appointmentId, lock: true });
    await assertEncounter(tx, auth, input.appointmentId);
    const [patient] = await tx.select({ id: patientIdentities.id }).from(patientIdentities).where(eq(patientIdentities.id, auth.patientId)).for("update").limit(1);
    if (!patient) throw new AuthorizationError();
    const [existing] = await tx.select({ id: dentalCharts.id, chartCiphertext: dentalCharts.chartCiphertext }).from(dentalCharts)
      .where(and(eq(dentalCharts.clinicId, auth.clinicId), eq(dentalCharts.patientId, auth.patientId))).for("update").limit(1);
    const current = existing ? validateTeeth(JSON.parse(decrypt(existing.chartCiphertext))) : { teeth: [], records: [] };
    const chart = validateTeeth({ teeth: tooth ? [...current.teeth.filter((entry) => !(entry.tooth === tooth.tooth && entry.surface === tooth.surface)), tooth] : current.teeth, records: record ? [...current.records.filter((entry) => entry.fdiNumber !== record.fdiNumber), record] : current.records });
    const [saved] = existing
      ? await tx.update(dentalCharts).set({ appointmentId: input.appointmentId, practitionerId: auth.practitionerId!, specialty: auth.specialty!, chartCiphertext: encrypt(JSON.stringify(chart)), updatedAt: new Date() }).where(eq(dentalCharts.id, existing.id)).returning({ id: dentalCharts.id })
      : await tx.insert(dentalCharts).values({ clinicId: auth.clinicId, patientId: auth.patientId, appointmentId: input.appointmentId, practitionerId: auth.practitionerId!, specialty: auth.specialty!, chartCiphertext: encrypt(JSON.stringify(chart)) }).returning({ id: dentalCharts.id });
    await tx.insert(auditEvents).values({ actorUserId: auth.actorUserId, clinicId: auth.clinicId, action: "clinical.dental_chart.updated", targetType: "dental_chart", targetId: saved.id, metadata: {} });
    return { id: saved.id, ...chart };
  });
}

export async function getDentalChart(actor: ClinicalActor, patientId: string, clinicId: string, appointmentId: string) {
  const auth = await requireClinicalAccess(actor, patientId, clinicId, "read_dental_chart", db, false, { appointmentId, lock: false });
  const [row] = await db.select({ id: dentalCharts.id, chartCiphertext: dentalCharts.chartCiphertext, updatedAt: dentalCharts.updatedAt })
    .from(dentalCharts).where(and(eq(dentalCharts.clinicId, auth.clinicId), eq(dentalCharts.patientId, auth.patientId))).limit(1);
  if (!row) return null;
  return { id: row.id, updatedAt: row.updatedAt, ...validateTeeth(JSON.parse(decrypt(row.chartCiphertext))) };
}
