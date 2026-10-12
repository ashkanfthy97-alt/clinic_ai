import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isUuid, genericFailure } from "@/lib/http";
import { getClinicalNotes } from "@/lib/clinical/records";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const clinicId = new URL(request.url).searchParams.get("clinicId") ?? "";
    if (!isUuid(clinicId)) return genericFailure();
    const token = (await cookies()).get(patientSessionCookieName())?.value;
    if (!token) return genericFailure(401);
    const patient = await resolvePatientSession(token);
    if (!patient) return genericFailure(401);
    const notes = await getClinicalNotes({ kind: "patient", token }, patient.id, clinicId);
    return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(403); }
}
