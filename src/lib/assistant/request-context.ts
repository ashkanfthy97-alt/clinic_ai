import type { AssistantToolContext } from "@/lib/assistant/tools/types";
import { getPatientSession } from "@/lib/patient-session";
import { getSession } from "@/lib/session";

export type AssistantContextResolution =
  | { ok: true; context: AssistantToolContext }
  | { ok: false; code: "unavailable" | "ambiguous_identity" | "unauthorized" };

/** Resolve identity only from the verified server sessions; request JSON is never consulted. */
export async function resolveAssistantContext(): Promise<AssistantContextResolution> {
  try {
    const [staff, patient] = await Promise.all([getSession(), getPatientSession()]);
    if (staff && patient) return { ok: false, code: "ambiguous_identity" };
    if (!staff && !patient) return { ok: false, code: "unauthorized" };
    if (staff) return { ok: true, context: { actor: { kind: "staff", userId: staff.userId, role: staff.role } } };
    return { ok: true, context: { actor: { kind: "patient", patientId: patient!.patientId, patientAccountId: patient!.patientAccountId } } };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

export function isSameOriginPost(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
