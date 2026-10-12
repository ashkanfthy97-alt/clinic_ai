import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { appointmentRequests } from "@/db/schema";
import { BookingError, createOnlineBooking } from "@/lib/appointments/booking";
import { genericFailure, isSameOriginMutation } from "@/lib/http";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
export const runtime = "nodejs";
type Context = { params: Promise<{ requestId: string }> };
export async function POST(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const cookie = patientSessionCookieName();
    const token = request.headers.get("cookie")?.split(";").map((x) => x.trim()).find((x) => x.startsWith(cookie + "="))?.slice(cookie.length + 1);
    const patient = token ? await resolvePatientSession(token) : null;
    if (!patient) return genericFailure(401);
    const { requestId } = await context.params;
    const [item] = await db.select().from(appointmentRequests).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.patientId, patient.id), eq(appointmentRequests.status, "slot_proposed"))).limit(1);
    if (!item?.proposedPractitionerId || !item.serviceId || !item.proposedStartsAt) return genericFailure(409);
    const appointment = await createOnlineBooking({ clinicId: item.clinicId, branchId: item.branchId, practitionerId: item.proposedPractitionerId, serviceId: item.serviceId, start: item.proposedStartsAt.toISOString() }, patient, `request-${item.id}`, { consentVersion: item.consentVersion });
    await db.update(appointmentRequests).set({ status: "converted" }).where(and(eq(appointmentRequests.id, item.id), eq(appointmentRequests.patientId, patient.id), eq(appointmentRequests.status, "slot_proposed")));
    return NextResponse.json({ ok: true, appointment: { id: appointment.id, status: appointment.status, startsAt: appointment.startsAt, referenceCode: appointment.referenceCode } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof BookingError ? 409 : 503); }
}
