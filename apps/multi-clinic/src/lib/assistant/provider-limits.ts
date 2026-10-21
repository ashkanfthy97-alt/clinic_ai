import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
type AssistantActor = { kind: "staff"; userId: string; clinicId: string } | { kind: "patient"; patientAccountId: string; clinicId: string } | { kind: "public"; identifier: string };

type Config = { requests: number; windowMs: number; globalConcurrency: number; actorConcurrency: number; leaseMs: number; dedupeMs: number };
type Rejected = { ok: false; code: "rate_limited" | "provider_busy" | "duplicate_request" | "limits_unavailable" | "request_cancelled" };
type Admission = { actorKey: string; operationKey: string; payloadKey: string; leaseId: string; now: Date };
type Repository = { acquire(input: Admission, config: Config): Promise<{ ok: true; leaseId: string } | Rejected>; release(leaseId: string): Promise<void> };
type Input = { actor: AssistantActor; operation: string; requestId?: string; payload: string | ArrayBuffer; signal?: AbortSignal };
type Lease = { ok: true; signal: AbortSignal; cancel(): void; release(): Promise<void> };

export function providerLimitConfig(env: NodeJS.ProcessEnv = process.env): Config {
  function setting(name: string, fallback: number, max: number) {
    const value = env[name] === undefined ? fallback : Number(env[name]);
    if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error("Invalid provider limit configuration");
    return value;
  }
  return {
    requests: setting("ASSISTANT_PROVIDER_REQUESTS", 20, 10_000),
    windowMs: setting("ASSISTANT_PROVIDER_WINDOW_MS", 60_000, 86_400_000),
    globalConcurrency: setting("ASSISTANT_PROVIDER_GLOBAL_CONCURRENCY", 8, 100),
    actorConcurrency: setting("ASSISTANT_PROVIDER_ACTOR_CONCURRENCY", 2, 10),
    leaseMs: 35_000,
    dedupeMs: setting("ASSISTANT_PROVIDER_DEDUPE_MS", 60_000, 86_400_000),
  };
}
function hash(value: string | ArrayBuffer) { return createHash("sha256").update(typeof value === "string" ? value : new Uint8Array(value)).digest("hex"); }

export function createProviderLimiter(repository: Repository, config: Config, clock: () => Date = () => new Date()) {
  return {
    async acquire(input: Input): Promise<Lease | Rejected> {
      if (input.signal?.aborted) return { ok: false, code: "request_cancelled" };
      const actorKey = hash(input.actor.kind === "staff" ? `staff:${input.actor.clinicId}:${input.actor.userId}` : input.actor.kind === "public" ? `public:${input.actor.identifier}` : `patient:${input.actor.clinicId}:${input.actor.patientAccountId}`);
      const payloadKey = hash(`${input.operation}:${hash(input.payload)}`);
      const operationKey = input.requestId ? hash(`${input.operation}:${input.requestId}`) : payloadKey;
      let admitted;
      try { admitted = await repository.acquire({ actorKey, operationKey, payloadKey, leaseId: randomUUID(), now: clock() }, config); }
      catch { return { ok: false, code: "limits_unavailable" }; }
      if (!admitted.ok) return admitted;
      const leaseId = admitted.leaseId;
      const controller = new AbortController();
      const cancel = () => controller.abort();
      input.signal?.addEventListener("abort", cancel, { once: true });
      if (input.signal?.aborted) cancel();
      // Stop requests before crash recovery can reclaim their database capacity.
      const timer = setTimeout(cancel, Math.max(1, config.leaseMs - 5_000));
      timer.unref?.();
      let released = false;
      return {
        ok: true, signal: controller.signal, cancel,
        async release() {
          if (released) return;
          released = true; clearTimeout(timer); cancel();
          input.signal?.removeEventListener("abort", cancel);
          // On DB failure the bounded lease remains occupied until expiry.
          try { await repository.release(leaseId); } catch { /* expiry is the fail-closed fallback */ }
        },
      };
    },
  };
}

export const databaseProviderLimitRepository: Repository = {
  async acquire(input, config) {
    const { db } = await import("@/db/client");
    return db.transaction(async tx => {
      await tx.execute(sql`SET LOCAL lock_timeout = '2s'`);
      await tx.execute(sql`SET LOCAL statement_timeout = '5s'`);
      // One global lock makes admission atomic across actors, endpoints and processes.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(19092301)`);
      const time = await tx.execute<{ now: Date }>(sql`SELECT clock_timestamp() AS now`);
      const now = new Date(time.rows[0].now);
      const windowUntil = new Date(now.getTime() + config.windowMs);
      await tx.execute(sql`DELETE FROM assistant_provider_operations WHERE dedupe_until <= ${now} AND lease_until <= ${now}`);
      await tx.execute(sql`DELETE FROM assistant_provider_windows WHERE window_until <= ${now}`);
      const counter = await tx.execute<{ attempts: number }>(sql`
        INSERT INTO assistant_provider_windows (actor_key, attempts, window_until) VALUES (${input.actorKey}, 1, ${windowUntil})
        ON CONFLICT (actor_key) DO UPDATE SET attempts = LEAST(assistant_provider_windows.attempts + 1, ${config.requests + 1})
        RETURNING attempts`);
      if (counter.rows[0].attempts > config.requests) return { ok: false, code: "rate_limited" };
      const duplicate = await tx.execute(sql`SELECT 1 FROM assistant_provider_operations WHERE actor_key = ${input.actorKey}
        AND (dedupe_until > ${now} OR (active AND lease_until > ${now})) AND (operation_key = ${input.operationKey} OR payload_key = ${input.payloadKey}) LIMIT 1`);
      if (duplicate.rows.length) return { ok: false, code: "duplicate_request" };
      const counts = await tx.execute<{ total: number; actor: number }>(sql`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE actor_key = ${input.actorKey})::int AS actor FROM assistant_provider_operations WHERE active AND lease_until > ${now}`);
      if (counts.rows[0].total >= config.globalConcurrency || counts.rows[0].actor >= config.actorConcurrency) return { ok: false, code: "provider_busy" };
      await tx.execute(sql`INSERT INTO assistant_provider_operations (lease_id, actor_key, operation_key, payload_key, active, lease_until, dedupe_until)
        VALUES (${input.leaseId}, ${input.actorKey}, ${input.operationKey}, ${input.payloadKey}, true,
          ${new Date(now.getTime() + config.leaseMs)}, ${new Date(now.getTime() + config.dedupeMs)})`);
      return { ok: true, leaseId: input.leaseId };
    });
  },
  async release(leaseId) {
    const { db } = await import("@/db/client");
    await db.execute(sql`UPDATE assistant_provider_operations SET active = false WHERE lease_id = ${leaseId}`);
  },
};

export async function acquireProviderLease(input: Input): Promise<Lease | Rejected> {
  try { return await createProviderLimiter(databaseProviderLimitRepository, providerLimitConfig()).acquire(input); }
  catch { return { ok: false, code: "limits_unavailable" }; }
}
export function providerLimitResponse(rejected: Rejected): Response {
  return Response.json({ ok: false, code: rejected.code }, { status: rejected.code === "limits_unavailable" ? 503 : rejected.code === "request_cancelled" ? 499 : 429, headers: { "Cache-Control": "no-store", "Retry-After": "5" } });
}
