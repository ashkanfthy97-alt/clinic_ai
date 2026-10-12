import {
  submitClinicApplication,
  validateApplication,
} from "@/lib/platform/applications";
import {
  canAttemptRateLimitedRequest,
  consumeAuthRateLimit,
} from "@/lib/auth/rate-limit";
import {
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request);
  if (!body) return genericFailure();
  try {
    const input = validateApplication(body);
    if (
      !(await canAttemptRateLimitedRequest(request, {
        scope: "clinic_application_ip",
        maximum: 30,
      })) ||
      !(await consumeAuthRateLimit({
        scope: "clinic_application_email",
        identifier: input.contactEmail,
        maximum: 5,
        windowMs: 900000,
      }))
    )
      return genericFailure(429);
    return Response.json(await submitClinicApplication(body), {
      status: 202,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return genericFailure();
  }
}
