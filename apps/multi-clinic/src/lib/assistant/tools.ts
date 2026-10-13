import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { appointmentRequests, appointments } from "@/db/schema";
import { assertClinicScope, type AuthorizedClinicScope, AuthorizationError } from "@/lib/auth/authorization";
import { getClinicalNotes } from "@/lib/clinical/records";
import { generateBookableSlots } from "@/lib/availability/generate";
import { getPublicBookingCatalog } from "@/lib/tenancy/public";
import { getAssistantTools, type AssistantToolName } from "./policy";

function boundedId(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value); }
function allowed(role: "doctor" | "receptionist", tool: AssistantToolName) {
  return getAssistantTools(role).some((candidate) => candidate.name === tool);
}

export async function runClinicAssistantTool(scope: AuthorizedClinicScope, tool: AssistantToolName, args: Record<string, unknown>) {
  if ((scope.role !== "doctor" && scope.role !== "receptionist") || !allowed(scope.role, tool)) throw new AuthorizationError();
  if (scope.role === "doctor" && tool === "read_clinical_record") {
    if (!boundedId(args.patientId) || !boundedId(args.appointmentId)) throw new Error("Invalid assistant input");
    const notes = await getClinicalNotes(scope, args.patientId, scope.clinicId, args.appointmentId);
    return { notes: notes.map((note) => ({ appointmentId: note.appointmentId, specialty: note.specialty, revisions: note.revisions })) };
  }
  if (scope.role === "receptionist" && tool === "queue_summary") {
    await assertClinicScope(scope, ["receptionist"]);
    const [appointmentCounts] = await db.select({ count: sql<number>`count(*)::int` }).from(appointments)
      .where(and(eq(appointments.clinicId, scope.clinicId), inArray(appointments.status, ["confirmed", "arrived"])));
    const [requestCounts] = await db.select({ count: sql<number>`count(*)::int` }).from(appointmentRequests)
      .where(and(eq(appointmentRequests.clinicId, scope.clinicId), inArray(appointmentRequests.status, ["new", "contacted"])));
    return { scheduledOrArrived: appointmentCounts?.count ?? 0, openContactRequests: requestCounts?.count ?? 0 };
  }
  if (scope.role === "receptionist" && tool === "scheduling_guidance") {
    return { guidance: "برای تغییر زمان، ابتدا ظرفیت و دسترسی همان شعبه را بررسی کنید. این راهنما اطلاعات بالینی را پردازش نمی‌کند." };
  }
  throw new AuthorizationError();
}

export async function runPublicAssistantTool(clinicId: string, tool: "public_services" | "available_times") {
  const catalog = await getPublicBookingCatalog(clinicId);
  if (tool === "public_services") {
    const unique = new Map<string, { name: string; priceAmount: number | null; currency: string }>();
    for (const row of catalog.combinations) unique.set(row.serviceId, { name: row.serviceName, priceAmount: row.priceAmount, currency: row.currency });
    return { services: [...unique.values()].slice(0, 100) };
  }
  const from = new Date(), through = new Date(from.getTime() + 14 * 86400_000), slots = [];
  for (const item of catalog.combinations.slice(0, 50)) {
    const available = await generateBookableSlots({ branchId: item.branchId, practitionerId: item.practitionerId, serviceId: item.serviceId, from, through });
    for (const slot of available.slice(0, 12 - slots.length)) slots.push({ startsAt: slot.start.toISOString(), branchId: slot.branchId, serviceId: slot.serviceId });
    if (slots.length >= 12) break;
  }
  return { slots };
}
