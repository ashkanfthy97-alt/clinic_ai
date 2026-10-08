import type { AssistantToolContext } from "@/lib/assistant/tools/types";
import { getPatientSession } from "@/lib/patient-session";
import {getOrCreateBookingDevice} from "@/lib/booking/identity";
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
    if (staff) return { ok: true, context: { actor: { kind: "staff", userId: staff.userId, clinicId: staff.clinicId, role: staff.role } } };
    return { ok: true, context: { actor: { kind: "patient", patientId: patient!.patientId, patientAccountId: patient!.patientAccountId, clinicId: patient!.clinicId, bookingDevice: await getOrCreateBookingDevice() } } };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

export function isSameOriginPost(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
