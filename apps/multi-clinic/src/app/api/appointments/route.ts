import { parsePatientInsurance } from "@/lib/insurance";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { appointmentRequests, appointments, clinicBranches, clinicPractitioners, clinics, services } from "@/db/schema";
import { appointmentProposalFingerprint, createOnlineBooking, BookingError } from "@/lib/appointments/booking";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { historyPage, historyPagination, HistoryPaginationError } from "@/lib/appointments/history-pagination";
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
    const { limit, appointmentsCursor: a, requestsCursor: r } = historyPagination(new URL(request.url).searchParams);
    const rows = await db.select({ id: appointments.id, insurance: appointments.insurance, cursorTime: sql<string>`to_char(${appointments.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, createdAt: appointments.createdAt, clinicId: appointments.clinicId, referenceCode: appointments.referenceCode, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status, patientCancellationHours: appointments.patientCancellationHours, clinicName: clinics.name, branchName: clinicBranches.name, practitionerName: clinicPractitioners.displayName, serviceName: services.name, timeZone: appointments.timeZone })
      .from(appointments).innerJoin(clinics, eq(clinics.id, appointments.clinicId)).innerJoin(clinicBranches, eq(clinicBranches.id, appointments.branchId)).innerJoin(clinicPractitioners, eq(clinicPractitioners.id, appointments.practitionerId)).innerJoin(services, eq(services.id, appointments.serviceId)).where(and(eq(appointments.patientId, identity.id), a ? or(lt(appointments.createdAt, sql`${a.timestamp}::timestamptz`), and(eq(appointments.createdAt, sql`${a.timestamp}::timestamptz`), lt(appointments.id, a.id))) : undefined)).orderBy(desc(appointments.createdAt), desc(appointments.id)).limit(limit + 1);
    const appointmentPage = historyPage(rows, limit);
    const now = Date.now();
    const appointmentItems = appointmentPage.items.map((row) => ({ ...row, canCancel: ["confirmed", "pending_confirmation"].includes(row.status) && row.startsAt.getTime() - now >= row.patientCancellationHours * 60 * 60_000 }));
    const requestRows = await db.select({ id: appointmentRequests.id, insurance: appointmentRequests.insurance, cursorTime: sql<string>`to_char(${appointmentRequests.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, clinicId: appointmentRequests.clinicId, branchId: appointmentRequests.branchId, serviceId: appointmentRequests.serviceId, consentVersion: appointmentRequests.consentVersion, status: appointmentRequests.status, preferredTimes: appointmentRequests.preferredTimes, createdAt: appointmentRequests.createdAt, clinicName: clinics.name, branchName: clinicBranches.name, proposedPractitionerId: appointmentRequests.proposedPractitionerId, proposedStartsAt: appointmentRequests.proposedStartsAt }).from(appointmentRequests).innerJoin(clinics, eq(clinics.id, appointmentRequests.clinicId)).innerJoin(clinicBranches, eq(clinicBranches.id, appointmentRequests.branchId)).where(and(eq(appointmentRequests.patientId, identity.id), r ? or(lt(appointmentRequests.createdAt, sql`${r.timestamp}::timestamptz`), and(eq(appointmentRequests.createdAt, sql`${r.timestamp}::timestamptz`), lt(appointmentRequests.id, r.id))) : undefined)).orderBy(desc(appointmentRequests.createdAt), desc(appointmentRequests.id)).limit(limit + 1);
    const requestPage = historyPage(requestRows, limit);
    const requests = requestPage.items.map((row) => ({ ...row, proposalFingerprint: appointmentProposalFingerprint(row) }));
    return NextResponse.json({ phoneVerified: identity.phoneVerified, appointments: appointmentItems, requests, pagination: { appointments: { nextCursor: appointmentPage.nextCursor }, requests: { nextCursor: requestPage.nextCursor } } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof HistoryPaginationError ? 400 : 503); }
}
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  if (!body) return genericFailure();
  let insurance;
  try { insurance = parsePatientInsurance(body.insurance); } catch { return genericFailure(400); }
  if (typeof body.expectedPatientId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.expectedPatientId)) return genericFailure(400);
  try {
    const identity = await patient(request);
    if (!identity) return genericFailure(401);
    if (identity.id !== body.expectedPatientId) return genericFailure(401);
    if (!identity.phoneVerified) return genericFailure(403);
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";
    const result = await createOnlineBooking({ clinicId: String(body.clinicId ?? ""), branchId: String(body.branchId ?? ""), practitionerId: String(body.practitionerId ?? ""), serviceId: String(body.serviceId ?? ""), start: String(body.start ?? ""), insurance }, identity, idempotencyKey, { consentVersion: String(body.consentVersion ?? "") });
    return NextResponse.json({ ok: true, appointment: { id: result.id, status: result.status, startsAt: result.startsAt, referenceCode: result.referenceCode } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof BookingError ? 409 : 503); }
}
