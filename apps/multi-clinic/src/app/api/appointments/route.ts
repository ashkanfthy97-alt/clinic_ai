import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { appointmentRequests, appointments, clinicBranches, clinicPractitioners, clinics, services } from "@/db/schema";
import { appointmentProposalFingerprint, createOnlineBooking, BookingError } from "@/lib/appointments/booking";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
async function patient(request: Request) {
  const cookie = patientSessionCookieName();
  const token = request.headers.get("cookie")?.split(";").map((x) => x.trim()).find((x) => x.startsWith(cookie + "="))?.slice(cookie.length + 1);
  return token ? resolvePatientSession(token) : null;
}
export async function GET(request: Request) {
  try {
    const identity = await patient(request);
    if (!identity) return genericFailure(401);
    const rows = await db.select({ id: appointments.id, clinicId: appointments.clinicId, referenceCode: appointments.referenceCode, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status, patientCancellationHours: appointments.patientCancellationHours, clinicName: clinics.name, branchName: clinicBranches.name, practitionerName: clinicPractitioners.displayName, serviceName: services.name, timeZone: appointments.timeZone })
      .from(appointments).innerJoin(clinics, eq(clinics.id, appointments.clinicId)).innerJoin(clinicBranches, eq(clinicBranches.id, appointments.branchId)).innerJoin(clinicPractitioners, eq(clinicPractitioners.id, appointments.practitionerId)).innerJoin(services, eq(services.id, appointments.serviceId)).where(eq(appointments.patientId, identity.id)).orderBy(asc(appointments.startsAt)).limit(100);
    const now = Date.now();
    const appointmentItems = rows.map((row) => ({ ...row, canCancel: ["confirmed", "pending_confirmation"].includes(row.status) && row.startsAt.getTime() - now >= row.patientCancellationHours * 60 * 60_000 }));
    const requestRows = await db.select({ id: appointmentRequests.id, clinicId: appointmentRequests.clinicId, branchId: appointmentRequests.branchId, serviceId: appointmentRequests.serviceId, consentVersion: appointmentRequests.consentVersion, status: appointmentRequests.status, preferredTimes: appointmentRequests.preferredTimes, createdAt: appointmentRequests.createdAt, clinicName: clinics.name, branchName: clinicBranches.name, proposedPractitionerId: appointmentRequests.proposedPractitionerId, proposedStartsAt: appointmentRequests.proposedStartsAt }).from(appointmentRequests).innerJoin(clinics, eq(clinics.id, appointmentRequests.clinicId)).innerJoin(clinicBranches, eq(clinicBranches.id, appointmentRequests.branchId)).where(eq(appointmentRequests.patientId, identity.id)).orderBy(asc(appointmentRequests.createdAt)).limit(100);
    const requests = requestRows.map((row) => ({ ...row, proposalFingerprint: appointmentProposalFingerprint(row) }));
    return NextResponse.json({ appointments: appointmentItems, requests }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(503); }
}
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  if (!body) return genericFailure();
  try {
    const identity = await patient(request);
    if (!identity) return genericFailure(401);
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";
    const result = await createOnlineBooking({ clinicId: String(body.clinicId ?? ""), branchId: String(body.branchId ?? ""), practitionerId: String(body.practitionerId ?? ""), serviceId: String(body.serviceId ?? ""), start: String(body.start ?? "") }, identity, idempotencyKey, { consentVersion: String(body.consentVersion ?? "") });
    return NextResponse.json({ ok: true, appointment: { id: result.id, status: result.status, startsAt: result.startsAt, referenceCode: result.referenceCode } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof BookingError ? 409 : 503); }
}
