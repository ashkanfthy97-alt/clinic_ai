import { NextResponse } from "next/server";
import { AuthorizationError, requireClinicMembership } from "@/lib/auth/authorization";
import { listClinicPatients, saveClinicPatient } from "@/lib/dental/patients";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try { const { clinicId } = await context.params; const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]); return NextResponse.json({ patients: await listClinicPatients(scope, { limit: Number(new URL(request.url).searchParams.get("limit") ?? 100), offset: Number(new URL(request.url).searchParams.get("offset") ?? 0) }) }, { headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try { const { clinicId } = await context.params, body = await readJsonObject(request, 32768); if (!body || (body.patientId && !isUuid(String(body.patientId)))) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]); const patient = await saveClinicPatient(scope, body.profile, body.patientId as string | undefined, body.appointmentId as string | undefined); return NextResponse.json({ ok: true, ...patient }, { status: 201, headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
