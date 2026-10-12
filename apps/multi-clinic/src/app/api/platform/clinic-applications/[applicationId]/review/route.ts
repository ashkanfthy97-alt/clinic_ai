import {
  requirePlatformAdmin,
  AuthorizationError,
} from "@/lib/auth/authorization";
import {
  reviewClinicApplication,
  ApplicationConflictError,
} from "@/lib/platform/applications";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  isUuid,
  readJsonObject,
} from "@/lib/http";
export const runtime = "nodejs";
function isUniqueConflict(error: unknown): boolean {
  const seen = new Set<object>();
  let current = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}
export async function POST(
  request: Request,
  context: { params: Promise<{ applicationId: string }> },
) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  try {
    const actor = await requirePlatformAdmin(),
      { applicationId } = await context.params,
      body = await readJsonObject(request, 2048);
    if (
      !isUuid(applicationId) ||
      !body ||
      !["approve", "reject", "request_changes"].includes(String(body.decision))
    )
      return genericFailure();
    return Response.json(
      await reviewClinicApplication(actor, applicationId, {
        decision: body.decision as "approve" | "reject" | "request_changes",
        slug: boundedText(body.slug, 80) ?? undefined,
        reason: boundedText(body.reason, 1000) ?? undefined,
      }),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return genericFailure(
      error instanceof AuthorizationError
        ? 403
        : error instanceof ApplicationConflictError || isUniqueConflict(error)
          ? 409
          : 400,
    );
  }
}
