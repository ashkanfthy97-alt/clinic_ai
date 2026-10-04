import { createHash } from "node:crypto";

import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { patientAuthRateLimits } from "@/db/schema";

/** Database-backed attempt window shared across app instances. The key is never stored raw. */
export async function consumePatientRateLimit(key: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): Promise<boolean> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const keyHash = createHash("sha256").update(key).digest("hex");
  const [row] = await db.insert(patientAuthRateLimits)
    .values({ keyHash, attempts: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: patientAuthRateLimits.keyHash,
      set: {
        attempts: sql`CASE WHEN ${patientAuthRateLimits.windowStartedAt} <= ${cutoff} THEN 1 ELSE ${patientAuthRateLimits.attempts} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${patientAuthRateLimits.windowStartedAt} <= ${cutoff} THEN ${now} ELSE ${patientAuthRateLimits.windowStartedAt} END`,
      },
    })
    .returning({ attempts: patientAuthRateLimits.attempts });
  return Boolean(row && row.attempts <= maxAttempts);
}

export async function clearPatientRateLimit(key: string): Promise<void> {
  const keyHash = createHash("sha256").update(key).digest("hex");
  await db.delete(patientAuthRateLimits).where(eq(patientAuthRateLimits.keyHash, keyHash));
}
