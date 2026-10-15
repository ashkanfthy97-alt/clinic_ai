import { getDoctorApplication } from "@/lib/platform/doctor-onboarding";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { LocalClinicMediaStorage, MAX_MEDIA_BYTES } from "@/lib/media/storage";
import { boundedText, genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const { user, application } = await getDoctorApplication();
    if (!application || application.status === "approved") return genericFailure(403);
    if (!(await consumeAuthRateLimit({ scope: "application_media_upload", identifier: user.id, maximum: 20, windowMs: 900000 }))) return genericFailure(429);
    const body = await readJsonObject(request, 7 * 1024 * 1024);
    if (body?.action === "delete") {
      const mediaId = boundedText(body.mediaId, 36); if (!mediaId) return genericFailure();
      await new LocalClinicMediaStorage().deleteApplicationMedia(mediaId);
      return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    const alt = boundedText(body?.alt, 300), contentType = boundedText(body?.contentType, 30), base64 = body?.base64;
    if (!alt || !contentType || typeof base64 !== "string" || base64.length > Math.ceil(MAX_MEDIA_BYTES / 3) * 4) return genericFailure();
    const data = Buffer.from(base64, "base64");
    if (!data.length || data.length > MAX_MEDIA_BYTES || data.toString("base64") !== base64) return genericFailure();
    return Response.json(await new LocalClinicMediaStorage().putApplication({ data, contentType, alt }), { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(); }
}
