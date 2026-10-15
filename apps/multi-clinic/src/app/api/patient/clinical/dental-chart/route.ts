import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { genericFailure, isUuid } from "@/lib/http";
import { getDentalChart } from "@/lib/clinical/records";
import { listDentalTreatments } from "@/lib/dental/patients";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try { const query = new URL(request.url).searchParams, clinicId = query.get("clinicId") ?? "", appointmentId = query.get("appointmentId") ?? ""; if (!isUuid(clinicId) || !isUuid(appointmentId)) return genericFailure(); const token = (await cookies()).get(patientSessionCookieName())?.value; const patient = token ? await resolvePatientSession(token) : null; if (!patient || !token) return genericFailure(401); const actor = { kind: "patient" as const, token }; const [chart, treatments] = await Promise.all([getDentalChart(actor, patient.id, clinicId, appointmentId), listDentalTreatments(actor, patient.id, clinicId, appointmentId)]); return NextResponse.json({ chart, treatments }, { headers: { "Cache-Control": "no-store" } }); } catch { return genericFailure(403); }
}
