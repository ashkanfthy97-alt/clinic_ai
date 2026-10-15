import type { DentalToothRecord } from "@/lib/dental/chart-model";
import { NextResponse } from "next/server";
import { AuthorizationError, requireClinicMembership } from "@/lib/auth/authorization";
import { getDentalChart, saveDentalChart } from "@/lib/clinical/records";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try {
    const { clinicId } = await context.params;
    const url = new URL(request.url);
    const patientId = url.searchParams.get("patientId") ?? "";
    const appointmentId = url.searchParams.get("appointmentId") ?? "";
    if (!isUuid(clinicId) || !isUuid(patientId) || !isUuid(appointmentId)) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    const chart = await getDentalChart(scope, patientId, clinicId, appointmentId);
    return NextResponse.json({ chart }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}

export async function PUT(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 16_384);
  if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params;
    const patientId = String(body.patientId ?? ""), appointmentId = String(body.appointmentId ?? "");
    if (!isUuid(clinicId) || !isUuid(patientId) || !isUuid(appointmentId) || (!body.tooth && !body.record) || (body.tooth && (typeof body.tooth !== "object" || Array.isArray(body.tooth))) || (body.record && (typeof body.record !== "object" || Array.isArray(body.record)))) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    const chart = await saveDentalChart(scope, { clinicId, patientId, appointmentId, tooth: body.tooth as { tooth: number; surface: string; condition: string } | undefined, record: body.record as DentalToothRecord | undefined });
    return NextResponse.json({ ok: true, chart }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
