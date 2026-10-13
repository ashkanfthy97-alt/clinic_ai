import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { requireClinicalAccess } from "@/lib/clinical/access";
import { createClinicalNoteInTransaction } from "@/lib/clinical/records";
import { consumeAssistantConfirmation, issueAssistantConfirmation } from "@/lib/assistant/confirmations";
import { runClinicAssistantTool } from "@/lib/assistant/tools";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject, boundedText } from "@/lib/http";
import type { AssistantToolName } from "@/lib/assistant/policy";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 16_384);
  if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params;
    if (!isUuid(clinicId)) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]);
    if (!(await consumeAuthRateLimit({ scope: "clinic_assistant_actor", identifier: `${scope.clinicId}:${scope.userId}`, maximum: 120, windowMs: 60_000 }))) return genericFailure(429);
    if (body.action === "confirm_draft") {
      if (scope.role !== "doctor") throw new AuthorizationError();
      const patientId = String(body.patientId ?? ""), appointmentId = String(body.appointmentId ?? ""), noteBody = boundedText(body.body, 12000);
      if (!isUuid(patientId) || !isUuid(appointmentId) || !noteBody || typeof body.confirmationToken !== "string") return genericFailure();
      const auth = await requireClinicalAccess(scope, patientId, clinicId, "write_note", undefined, false, { appointmentId, lock: false });
      if (!auth.specialty) throw new AuthorizationError();
      const payload = { patientId, clinicId, appointmentId, specialty: auth.specialty, body: noteBody };
      const note = await consumeAssistantConfirmation(scope, body.confirmationToken, payload, (tx) => createClinicalNoteInTransaction(scope, payload, tx));
      return NextResponse.json({ ok: true, note }, { status: 201, headers: { "Cache-Control": "no-store" } });
    }
    if (body.tool === "draft_note") {
      if (scope.role !== "doctor") throw new AuthorizationError();
      const patientId = String(body.patientId ?? ""), appointmentId = String(body.appointmentId ?? ""), noteBody = boundedText(body.body, 12000);
      if (!isUuid(patientId) || !isUuid(appointmentId) || !noteBody) return genericFailure();
      const auth = await requireClinicalAccess(scope, patientId, clinicId, "write_note", undefined, false, { appointmentId, lock: false });
      if (!auth.specialty) throw new AuthorizationError();
      const payload = { patientId, clinicId, appointmentId, specialty: auth.specialty, body: noteBody };
      const confirmationToken = await issueAssistantConfirmation(scope, payload);
      return NextResponse.json({ requiresConfirmation: true, confirmationToken, summary: "این متن پس از تأیید شما به پروندهٔ بیمار افزوده می‌شود." }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof body.tool !== "string" || !["queue_summary", "scheduling_guidance", "read_clinical_record"].includes(body.tool)) return genericFailure();
    const args = body.arguments && typeof body.arguments === "object" && !Array.isArray(body.arguments) ? body.arguments as Record<string, unknown> : {};
    const result = await runClinicAssistantTool(scope, body.tool as AssistantToolName, args);
    return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
