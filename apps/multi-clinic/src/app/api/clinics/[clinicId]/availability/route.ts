import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { getDoctorSchedule, saveDoctorSchedule } from "@/lib/dental/availability";
import type { DoctorScheduleInput } from "@/lib/dental/availability-validation";
import { genericFailure, isUuid, isSameOriginMutation, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try { const { clinicId } = await context.params, query = new URL(request.url).searchParams, branchId = query.get("branchId") ?? "", practitionerId = query.get("practitionerId") ?? ""; if (![branchId, practitionerId].every(isUuid)) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor"]); return NextResponse.json({ schedule: await getDoctorSchedule(scope, branchId, practitionerId) }, { headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
export async function PUT(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try { const { clinicId } = await context.params, body = await readJsonObject(request, 32768); if (!body || !isUuid(String(body.branchId)) || !isUuid(String(body.practitionerId))) return genericFailure(); const scope = await requireClinicMembership(clinicId, ["doctor"]); return NextResponse.json(await saveDoctorSchedule(scope, String(body.branchId), String(body.practitionerId), body.schedule as DoctorScheduleInput), { headers: { "Cache-Control": "no-store" } }); } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 409); }
}
