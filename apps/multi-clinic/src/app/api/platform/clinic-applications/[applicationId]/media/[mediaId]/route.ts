import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { LocalClinicMediaStorage } from "@/lib/media/storage";
import { genericFailure } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{applicationId:string;mediaId:string}> }) {
  try {
    const actor = await requirePlatformAdmin();
    const { applicationId, mediaId } = await context.params;
    const image = await new LocalClinicMediaStorage().getApplicationMediaForReview(actor, applicationId, mediaId);
    return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return genericFailure(404); }
}
