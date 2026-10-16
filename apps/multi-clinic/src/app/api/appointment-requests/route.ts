import { parsePatientInsurance } from "@/lib/insurance";
import { NextResponse } from "next/server";
import { BookingError, createAppointmentRequest } from "@/lib/appointments/booking";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { canAttemptRateLimitedRequest } from "@/lib/auth/rate-limit";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 4096);
  if (!body) return genericFailure();
  let insurance;
  try { insurance = parsePatientInsurance(body.insurance); } catch { return genericFailure(400); }
  try {
    if (!(await canAttemptRateLimitedRequest(request, { scope: "patient_request_ip", maximum: 30, windowMs: 60 * 60_000 }))) return genericFailure(429);
    const result = await createAppointmentRequest({ clinicId: String(body.clinicId ?? ""), branchId: String(body.branchId ?? ""), serviceId: typeof body.serviceId === "string" ? body.serviceId : undefined, insurance, mobile: body.mobile, preferredTimes: body.preferredTimes, contactMethod: body.contactMethod, privacyConsent: body.privacyConsent === true, consentVersion: String(body.consentVersion ?? "") });
    return NextResponse.json({ ok: true, request: result, message: "درخواست تماس ثبت شد؛ این درخواست نوبت قطعی نیست." }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof BookingError ? 400 : 503); }
}
