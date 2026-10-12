import { NextResponse } from "next/server";
import { acceptAppointmentProposal, BookingError } from "@/lib/appointments/booking";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
export const runtime = "nodejs";
type Context = { params: Promise<{ requestId: string }> };
export async function POST(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 1024);
  if (!body || typeof body.proposalFingerprint !== "string") return genericFailure(400);
  try {
    const cookie = patientSessionCookieName();
    const token = request.headers.get("cookie")?.split(";").map((x) => x.trim()).find((x) => x.startsWith(cookie + "="))?.slice(cookie.length + 1);
    const patient = token ? await resolvePatientSession(token) : null;
    if (!patient) return genericFailure(401);
    const { requestId } = await context.params;
    const appointment = await acceptAppointmentProposal(requestId, patient, body.proposalFingerprint);
    return NextResponse.json({ ok: true, appointment: { id: appointment.id, status: appointment.status, startsAt: appointment.startsAt, referenceCode: appointment.referenceCode } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof BookingError ? 409 : 503); }
}
