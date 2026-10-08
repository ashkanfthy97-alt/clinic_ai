"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { auditLog, patients, toothRecords } from "@/db/schema";
import { t } from "@/lib/i18n";
import { canEditDentalChart } from "@/lib/dental-chart-access";
import { getSession } from "@/lib/session";
import { toothStatusValues, type ToothStatus } from "@/lib/status";

export type ChartActionResult = { ok: true } | { ok: false; error: string };

const validFdiNumbers = new Set([
  11, 12, 13, 14, 15, 16, 17, 18,
  21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48,
]);

function isToothStatus(value: string): value is ToothStatus {
  return (toothStatusValues as readonly string[]).includes(value);
}

export async function saveToothRecord(
  patientId: number,
  fdiNumber: number,
  status: string,
  rawNote: string,
): Promise<ChartActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: t.chart.errors.noSession };
  if (!canEditDentalChart(session.role)) return { ok: false, error: t.chart.errors.forbidden };
  if (
    !Number.isSafeInteger(patientId) || patientId <= 0 ||
    !Number.isSafeInteger(fdiNumber) || !validFdiNumbers.has(fdiNumber) ||
    !isToothStatus(status) || typeof rawNote !== "string" || rawNote.length > 2000
  ) {
    return { ok: false, error: t.chart.errors.invalid };
  }

  const note = rawNote.trim() || null;
  try {
    const result = await db.transaction(async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, session.clinicId), isNull(patients.deletedAt)))
        .for("update")
        .limit(1);
      if (!patient) return { ok: false as const, error: t.chart.errors.patientNotFound };

      const [record] = await tx
        .insert(toothRecords)
        .values({ clinicId: session.clinicId, patientId, fdiNumber, status, note, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [toothRecords.patientId, toothRecords.fdiNumber],
          set: { status, note, updatedAt: new Date() },
        })
        .returning({ id: toothRecords.id });

      await tx.insert(auditLog).values({
        actorId: session.userId,
        clinicId: session.clinicId,
        action: "tooth-record.upsert",
        entity: "tooth_records",
        entityId: String(record.id),
        diff: JSON.stringify({ patientId, fdiNumber, status, changedFields: ["status", "note"] }),
      });
      return { ok: true as const };
    });
    if (!result.ok) return result;

    revalidatePath(`/patients/${patientId}`);
    revalidatePath(`/patients/${patientId}/chart`);
    return { ok: true };
  } catch {
    return { ok: false, error: t.chart.errors.saveFailed };
  }
}
