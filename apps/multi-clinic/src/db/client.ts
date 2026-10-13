import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { schema } from "./schema";

const globalForDb = globalThis as typeof globalThis & { networkHealthPool?: Pool };

function createPool(): Pool {
  // Never fall back to an implicit local database. The invalid sentinel keeps
  // build-time imports safe; migrations separately require DATABASE_URL.
  const connectionString = process.env.DATABASE_URL ?? "postgresql://invalid.invalid:1/network_health";
  return new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 2_000 });
}

export const pool = globalForDb.networkHealthPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.networkHealthPool = pool;

export const db = drizzle(pool, { schema });
