import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { reviewPractitionerCredential } from "@/lib/clinics/operations";
import {
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string; practitionerId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 1024);
  if (body?.verified !== "true" && body?.verified !== "false")
    return genericFailure();
  try {
    const actor = await requirePlatformAdmin();
    const { clinicId, practitionerId } = await context.params;
    await reviewPractitionerCredential(
      actor,
      clinicId,
      practitionerId,
      body.verified === "true",
    );
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure(403);
  }
}
