import { LocalClinicMediaStorage } from "@/lib/media/storage";
import {
  requireClinicMembership,
  requirePlatformAdmin,
} from "@/lib/auth/authorization";
import { isUuid, genericFailure } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ clinicId: string; mediaId: string }> },
) {
  try {
    const { clinicId, mediaId } = await context.params;
    if (!isUuid(clinicId) || !isUuid(mediaId)) return genericFailure(404);
    const storage = new LocalClinicMediaStorage();
    let media;
    if (new URL(request.url).searchParams.get("review") === "true") {
      media = await storage.getForReview(
        await requirePlatformAdmin(),
        clinicId,
        mediaId,
      );
    } else {
      media = await storage.getForOwner(
        await requireClinicMembership(clinicId, ["owner", "doctor"]),
        mediaId,
      );
    }
    return new Response(new Uint8Array(media.data), {
      headers: {
        "Content-Type": media.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    return genericFailure(404);
  }
}
