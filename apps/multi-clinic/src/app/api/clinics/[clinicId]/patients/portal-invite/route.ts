import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { notifyPatientPortal } from "@/lib/dental/portal-notifications";
import { genericFailure, isUuid, isSameOriginMutation, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try { const { clinicId } = await context.params, body = await readJsonObject(request, 2048); if (!body || !isUuid(String(body.patientId)) || (body.treatmentId && !isUuid(String(body.treatmentId)))) return genericFailure(); const scope = await requireClinicMembership(clinicId, body.treatmentId ? ["doctor"] : ["doctor", "receptionist"]); return NextResponse.json(await notifyPatientPortal(scope, String(body.patientId), body.treatmentId ? String(body.treatmentId) : undefined), { headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
