import { LocalClinicMediaStorage } from "@/lib/media/storage";
import { genericFailure } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ mediaId: string }> }) {
  try {
    const { mediaId } = await context.params;
    const image = await new LocalClinicMediaStorage().getApplicationMedia(mediaId);
    return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return genericFailure(404); }
}
