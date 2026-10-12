import { db } from "@/db/client";
import { auditEvents, clinicApplications } from "@/db/schema";
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { boundedText, genericFailure, isSameOriginMutation, normalizeEmail, readJsonObject } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 8192);
  const clinicName = boundedText(body?.clinicName, 160);
  const treatmentCategory = boundedText(body?.treatmentCategory, 100);
  const contactName = boundedText(body?.contactName, 160);
  const contactEmail = normalizeEmail(body?.contactEmail);
  const contactPhone = body?.contactPhone === undefined ? null : boundedText(body.contactPhone, 40);
  const requestedSlug = body?.requestedSlug === undefined ? null : boundedText(body.requestedSlug, 80);
  const publicAddress = body?.publicAddress === undefined ? null : boundedText(body.publicAddress, 300);
  const description = body?.description === undefined ? null : boundedText(body.description, 1500, 0);
  if (
    !body || !clinicName || !treatmentCategory || !contactName || !contactEmail ||
    (body.contactPhone !== undefined && !contactPhone) ||
    (body.requestedSlug !== undefined && !requestedSlug) ||
    (body.publicAddress !== undefined && !publicAddress) ||
    (body.description !== undefined && !description)
  ) return genericFailure();
  if (requestedSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requestedSlug)) return genericFailure();

  try {
    const ipAllowed = await canAttemptRateLimitedRequest(request, {
      scope: "clinic_application_ip",
      maximum: 30,
    });
    const emailAllowed = ipAllowed && await consumeAuthRateLimit({
      scope: "clinic_application_email",
      identifier: contactEmail,
      maximum: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!emailAllowed) return genericFailure(429);

    await db.transaction(async (tx) => {
      const [application] = await tx
        .insert(clinicApplications)
        .values({
          clinicName,
          treatmentCategory,
          contactName,
          contactEmail,
          contactPhone,
          requestedSlug,
          publicAddress,
          description,
          status: "pending",
        })
        .returning({ id: clinicApplications.id });
      await tx.insert(auditEvents).values({
        action: "clinic_application.submitted",
        targetType: "clinic_application",
        targetId: application.id,
        metadata: { status: "pending" },
      });
    });
    return Response.json({ status: "pending" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch {
    return genericFailure(503);
  }
}
