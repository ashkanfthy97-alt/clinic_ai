import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, clinicPractitioners, clinics } from "@/db/schema";
import { assertClinicScope, AuthorizationError, type AuthorizedClinicScope } from "@/lib/auth/authorization";
import { verifiedClinicalPractitioner } from "./verified-practitioner";
import { resolvePatientSession } from "@/lib/patients/session";

export type ClinicalAction =
  | "read_records"
  | "write_note"
  | "read_dental_chart"
  | "write_dental_chart"
  | "read_schedule"
  | "read_own_summary";
export type ClinicalActor = AuthorizedClinicScope | { kind: "patient"; token: string };
export type ClinicalAuthorization = {
  readonly patientId: string;
  readonly clinicId: string;
  readonly actorUserId: string | null;
  readonly actorPatientId: string | null;
  readonly role: "owner" | "manager" | "doctor" | "receptionist" | "patient";
  readonly practitionerId: string | null;
  readonly specialty: string | null;
  readonly appointmentId: string | null;
};
type Connection = Pick<typeof db, "select">;

function uuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function requireClinicalAccess(
  actor: ClinicalActor,
  patientId: string,
  clinicId: string,
  action: ClinicalAction,
  connection: Connection = db,
  lockMembership = false,
  encounter?: { appointmentId: string; lock: boolean },
): Promise<ClinicalAuthorization> {
  if (!uuid(patientId) || !uuid(clinicId)) throw new AuthorizationError();
  if ("kind" in actor) {
    if (actor.kind !== "patient" || !["read_records", "read_dental_chart"].includes(action)) throw new AuthorizationError();
    const patient = await resolvePatientSession(actor.token);
    if (!patient || patient.id !== patientId) throw new AuthorizationError();
    const patientAppointmentQuery = connection.select({ id: appointments.id }).from(appointments)
      .where(and(eq(appointments.clinicId, clinicId), eq(appointments.patientId, patientId), inArray(appointments.status, ["confirmed", "arrived", "completed", "no_show"]), ...(encounter ? [eq(appointments.id, encounter.appointmentId)] : [])))
      .limit(1);
    const [hasAppointment] = await (encounter?.lock ? patientAppointmentQuery.for("update", { of: appointments }) : patientAppointmentQuery);
    if (!hasAppointment) throw new AuthorizationError();
    if (action === "read_dental_chart") {
      const [dentalVisit] = await connection.select({ id: appointments.id }).from(appointments).innerJoin(clinicPractitioners, and(eq(clinicPractitioners.id, appointments.practitionerId), eq(clinicPractitioners.clinicId, appointments.clinicId))).innerJoin(clinics, eq(clinics.id, appointments.clinicId)).where(and(eq(appointments.id, hasAppointment.id), eq(clinicPractitioners.specialty, "دندان‌پزشکی"), verifiedClinicalPractitioner())).limit(1);
      if (!dentalVisit) throw new AuthorizationError();
    }
    return { patientId, clinicId, actorUserId: null, actorPatientId: patient.id, role: "patient", practitionerId: null, specialty: null, appointmentId: hasAppointment.id };
  }

  await assertClinicScope(actor, ["owner", "manager", "doctor", "receptionist"], connection, lockMembership);
  if (action === "read_own_summary" || action === "read_schedule") {
    if (action === "read_schedule" && !["owner", "manager", "doctor", "receptionist"].includes(actor.role)) throw new AuthorizationError();
    if (action === "read_own_summary") throw new AuthorizationError();
    const [appointment] = await connection.select({ id: appointments.id }).from(appointments)
      .where(and(eq(appointments.clinicId, clinicId), eq(appointments.patientId, patientId), inArray(appointments.status, ["confirmed", "arrived", "completed", "no_show"])))
      .limit(1);
    if (!appointment || actor.clinicId !== clinicId) throw new AuthorizationError();
    return { patientId, clinicId, actorUserId: actor.userId, actorPatientId: null, role: actor.role, practitionerId: null, specialty: null, appointmentId: appointment.id };
  }
  if (actor.role !== "doctor" || actor.clinicId !== clinicId) throw new AuthorizationError();
  if (["write_note", "read_dental_chart", "write_dental_chart"].includes(action) && !encounter?.appointmentId) throw new AuthorizationError();
  const assignedQuery = connection.select({ id: clinicPractitioners.id, specialty: clinicPractitioners.specialty, appointmentId: appointments.id })
    .from(clinicPractitioners).innerJoin(appointments, and(
      eq(appointments.practitionerId, clinicPractitioners.id),
      eq(appointments.clinicId, clinicPractitioners.clinicId),
    )).innerJoin(clinics, eq(clinics.id, clinicPractitioners.clinicId))
    .where(and(
      eq(clinicPractitioners.userId, actor.userId), eq(clinicPractitioners.clinicId, clinicId),
      verifiedClinicalPractitioner(), eq(appointments.patientId, patientId),
      inArray(appointments.status, ["confirmed", "arrived", "completed"]),
      ...(encounter ? [eq(appointments.id, encounter.appointmentId)] : []),
    )).limit(1);
  const [assigned] = await (encounter?.lock ? assignedQuery.for("update", { of: [clinicPractitioners, appointments] }) : assignedQuery);
  if (!assigned) throw new AuthorizationError();
  if ((action === "read_dental_chart" || action === "write_dental_chart") && assigned.specialty !== "دندان‌پزشکی") throw new AuthorizationError();
  return { patientId, clinicId, actorUserId: actor.userId, actorPatientId: null, role: actor.role, practitionerId: assigned.id, specialty: assigned.specialty, appointmentId: assigned.appointmentId };
}
