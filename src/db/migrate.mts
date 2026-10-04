/**
 * Applies pending Drizzle migrations to the database named in DATABASE_URL.
 * Reads SQL migration files from src/db/migrations, tracks state in the
 * drizzle.__drizzle_migrations table.
 *
 * Usage: npm run db:migrate
 */
import "./env.mts";

import { migrate } from "drizzle-orm/node-postgres/migrator";

import { db } from "./index";

try {
  await migrate(db, { migrationsFolder: "./src/db/migrations" });
  console.log("Migrations applied successfully.");
} catch (error) {
  console.error("Migration failed:", error);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}

process.exit(process.exitCode ?? 0);
