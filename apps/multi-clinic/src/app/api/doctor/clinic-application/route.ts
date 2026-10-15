import { getDoctorApplication, saveDoctorApplication } from "@/lib/platform/doctor-onboarding";
import { AuthorizationError } from "@/lib/auth/authorization";
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { genericFailure, readJsonObject, isSameOriginMutation } from "@/lib/http";
export const runtime = "nodejs";
export async function GET() {
  try { const { application } = await getDoctorApplication(); return Response.json({ application }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return genericFailure(403); }
}
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request); if (!body) return genericFailure();
  try {
    const { user } = await getDoctorApplication();
    if (!(await canAttemptRateLimitedRequest(request, { scope: "doctor_application_ip", maximum: 30 })) || !(await consumeAuthRateLimit({ scope: "doctor_application_user", identifier: user.id, maximum: 10, windowMs: 900000 }))) return genericFailure(429);
    return Response.json(await saveDoctorApplication(body), { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
