import { requireClinicMembership } from "@/lib/auth/authorization";
import {
  saveClinicProfile,
  submitClinicProfile,
} from "@/lib/platform/profiles";
import {
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const { clinicId } = await context.params,
      scope = await requireClinicMembership(clinicId, ["owner", "doctor"]),
      body = await readJsonObject(request, 32768);
    if (!body) return genericFailure();
    if (body.action === "submit") await submitClinicProfile(scope);
    else await saveClinicProfile(scope, body);
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
