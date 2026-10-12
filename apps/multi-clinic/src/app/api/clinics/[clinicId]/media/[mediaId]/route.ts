import { LocalClinicMediaStorage } from "@/lib/media/storage";
import { isUuid, genericFailure } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  context: { params: Promise<{ clinicId: string; mediaId: string }> },
) {
  try {
    const { clinicId, mediaId } = await context.params;
    if (!isUuid(clinicId) || !isUuid(mediaId)) return genericFailure(404);
    const media = await new LocalClinicMediaStorage().getApprovedPublic(
      clinicId,
      mediaId,
    );
    if (!media) return genericFailure(404);
    return new Response(new Uint8Array(media.data), {
      headers: {
        "Content-Type": media.contentType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    return genericFailure(404);
  }
}
