import { requirePlatformAdmin } from "@/lib/auth/authorization";
import {
  reviewBranchPublication,
  OperationInputError,
} from "@/lib/clinics/operations";
import {
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ clinicId: string; branchId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 1024);
  if (
    typeof body?.expectedFingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(body.expectedFingerprint)
  )
    return genericFailure();
  try {
    const actor = await requirePlatformAdmin();
    const { clinicId, branchId } = await context.params;
    await reviewBranchPublication(
      actor,
      clinicId,
      branchId,
      body.expectedFingerprint,
    );
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return genericFailure(error instanceof OperationInputError ? 409 : 403);
  }
}
