import type { AssistantAuditEvent } from "@/lib/assistant/tools/types";

/** Append a minimal assistant audit event. Clinical values and user text are never stored. */
export async function auditAssistantTool(event: AssistantAuditEvent): Promise<void> {
  const { db } = await import("@/db");
  const { auditLog } = await import("@/db/schema");
  const target = event.targetId === undefined ? undefined : `${event.tool}:${event.targetId}`;
  await db.insert(auditLog).values({
    clinicId: event.actor.clinicId,
    actorId: event.actor.kind === "staff" ? event.actor.userId : null,
    patientAccountId: event.actor.kind === "patient" ? event.actor.patientAccountId : null,
    action: "assistant.read",
    entity: "assistant_tool",
    entityId: target?.slice(0, 60),
    diff: JSON.stringify({ role: event.actor.kind === "patient" ? "patient" : event.actor.role, tool: event.tool, outcome: event.outcome }),
  });
}
