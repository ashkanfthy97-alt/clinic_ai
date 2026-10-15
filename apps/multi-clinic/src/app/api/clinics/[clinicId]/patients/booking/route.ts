import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { createStaffPatientBooking } from "@/lib/dental/patients";
import { genericFailure, isUuid, isSameOriginMutation, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try { const { clinicId } = await context.params, body = await readJsonObject(request, 4096); if (!body || ![body.patientId, body.branchId, body.practitionerId, body.serviceId].every((value) => isUuid(String(value)))) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]); const result = await createStaffPatientBooking(scope, { patientId: String(body.patientId), branchId: String(body.branchId), practitionerId: String(body.practitionerId), serviceId: String(body.serviceId), start: String(body.start), idempotencyKey: request.headers.get("idempotency-key") ?? "" }); return NextResponse.json({ ok: true, appointment: result }, { status: 201, headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 409); }
}
