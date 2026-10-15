import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { completeDentalTreatment, listDentalTreatments } from "@/lib/dental/patients";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try { const { clinicId } = await context.params, query = new URL(request.url).searchParams, patientId = query.get("patientId") ?? "", appointmentId = query.get("appointmentId") ?? ""; if (!isUuid(patientId) || !isUuid(appointmentId)) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor"]); return NextResponse.json({ treatments: await listDentalTreatments(scope, patientId, clinicId, appointmentId) }, { headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try { const { clinicId } = await context.params, body = await readJsonObject(request, 16384); if (!body || !isUuid(String(body.patientId)) || !isUuid(String(body.appointmentId))) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor"]); const result = await completeDentalTreatment(scope, { patientId: String(body.patientId), appointmentId: String(body.appointmentId), procedure: body.procedure as string, notes: body.notes as string, toothRef: body.toothRef as number | null }); return NextResponse.json({ ok: true, ...result }, { status: 201, headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
