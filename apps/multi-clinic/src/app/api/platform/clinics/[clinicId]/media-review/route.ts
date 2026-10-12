import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { reviewClinicMedia } from "@/lib/platform/profiles";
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
      body = await readJsonObject(request, 2048);
    if (
      !body ||
      !isUuid(clinicId) ||
      typeof body.mediaId !== "string" ||
      !isUuid(body.mediaId) ||
      (body.decision !== "approve" && body.decision !== "reject")
    )
      return genericFailure();
    await reviewClinicMedia(
      actor,
      clinicId,
      body.mediaId,
      body.decision,
      boundedText(body.reason, 1000) ?? undefined,
    );
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
