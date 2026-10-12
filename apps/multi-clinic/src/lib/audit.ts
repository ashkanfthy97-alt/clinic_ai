import "server-only";
import { db } from "@/db/client";
import { auditEvents } from "@/db/schema";

type SafeMetadata = Record<string, string | number | boolean | null>;

export async function recordAuditEvent(input: {
  actorUserId?: string | null;
  clinicId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: SafeMetadata;
}): Promise<void> {
  if (!/^[a-z0-9_.:-]{1,100}$/i.test(input.action) || !/^[a-z0-9_-]{1,80}$/i.test(input.targetType)) {
    throw new Error("Invalid audit event");
  }
  await db.insert(auditEvents).values({
    actorUserId: input.actorUserId ?? null,
    clinicId: input.clinicId ?? null,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    metadata: input.metadata ?? {},
  });
}
