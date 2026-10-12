import {
  getApplicationForEdit,
  resubmitClinicApplication,
} from "@/lib/platform/applications";
import {
  consumeAuthRateLimit,
  canAttemptRateLimitedRequest,
} from "@/lib/auth/rate-limit";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request),
    token = boundedText(body?.editToken, 128);
  if (!body || !token) return genericFailure();
  try {
    if (
      !(await canAttemptRateLimitedRequest(request, {
        scope: "application_edit_ip",
        maximum: 30,
      })) ||
      !(await consumeAuthRateLimit({
        scope: "application_edit",
        identifier: token,
        maximum: 10,
        windowMs: 900000,
      }))
    )
      return genericFailure(429);
    const result =
      body.action === "status"
        ? await getApplicationForEdit(token)
        : await resubmitClinicApplication(token, body);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return genericFailure();
  }
}
