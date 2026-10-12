import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { reviewClinicProfile } from "@/lib/platform/profiles";
import {
  genericFailure,
  isSameOriginMutation,
  isUuid,
  boundedText,
  readJsonObject,
} from "@/lib/http";
export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const actor = await requirePlatformAdmin(),
      { clinicId } = await context.params,
      body = await readJsonObject(request, 4096);
    if (
      !body ||
      !isUuid(clinicId) ||
      !["publish", "request_changes", "suspend"].includes(String(body.decision))
    )
      return genericFailure();
    const attributes =
      typeof body.verifiedAttributes === "string"
        ? body.verifiedAttributes
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    await reviewClinicProfile(actor, clinicId, {
      decision: body.decision as "publish" | "request_changes" | "suspend",
      reason: boundedText(body.reason, 1000) ?? undefined,
      verifiedAttributes: attributes,
    });
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
