import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and point it at your local PostgreSQL instance.",
  );
}

const pool = new Pool({
  connectionString,
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  lock_timeout: 5000,
  idle_in_transaction_session_timeout: 10000,
});

export const db = drizzle(pool, { schema });
export { schema };
