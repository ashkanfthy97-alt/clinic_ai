import { requireClinicMembership } from "@/lib/auth/authorization";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { LocalClinicMediaStorage, MAX_MEDIA_BYTES } from "@/lib/media/storage";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const { clinicId } = await context.params,
      scope = await requireClinicMembership(clinicId, ["owner", "doctor"]);
    if (
      !(await consumeAuthRateLimit({
        scope: "media_upload",
        identifier: scope.clinicId,
        maximum: 30,
        windowMs: 900000,
      }))
    )
      return genericFailure(429);
    const body = await readJsonObject(request, 7 * 1024 * 1024);
    if (!body) return genericFailure();
    if (body.action === "delete") {
      const mediaId = boundedText(body.mediaId, 36);
      if (!mediaId) return genericFailure();
      await new LocalClinicMediaStorage().delete(scope, mediaId);
      return Response.json(
        { ok: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const alt = boundedText(body.alt, 300, 0),
      contentType = boundedText(body.contentType, 30),
      base64 = body.base64;
    if (
      typeof base64 !== "string" ||
      base64.length > Math.ceil(MAX_MEDIA_BYTES / 3) * 4 ||
      !base64.length ||
      alt === null ||
      !contentType ||
      typeof body.decorative !== "boolean"
    )
      return genericFailure();
    // Node's decoder is permissive; a bounded canonical round-trip rejects
    // whitespace, invalid alphabet/padding and nonzero unused bits in linear time.
    const data = Buffer.from(base64, "base64");
    if (
      !data.length ||
      data.length > MAX_MEDIA_BYTES ||
      data.toString("base64") !== base64
    )
      return genericFailure();
    const result = await new LocalClinicMediaStorage().put({
      scope,
      data,
      contentType,
      alt,
      decorative: body.decorative,
      replaceMediaId: boundedText(body.replaceMediaId, 36) ?? undefined,
    });
    return Response.json(
      { ...result, status: "pending_review" },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
