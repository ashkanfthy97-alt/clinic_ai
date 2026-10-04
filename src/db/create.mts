/**
 * One-off bootstrap script: creates the database named in DATABASE_URL
 * if it does not already exist. Connects to the server's default
 * "postgres" database to run CREATE DATABASE.
 *
 * Usage: npm run db:create
 */
import "./env.mts";

import postgres from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env.local first.",
  );
  process.exit(1);
}

const parsed = new URL(url);
const dbName = parsed.pathname.replace(/^\//, "");
if (!dbName || /[^\w]/.test(dbName)) {
  console.error(`Refusing to create database with unusual name: "${dbName}"`);
  process.exit(1);
}

// Connect to the maintenance database on the same server.
parsed.pathname = "/postgres";
const admin = new postgres.Client({ connectionString: parsed.toString() });

try {
  await admin.connect();
  const exists = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [dbName],
  );
  if (exists.rowCount && exists.rowCount > 0) {
    console.log(`Database "${dbName}" already exists. Nothing to do.`);
  } else {
    await admin.query(`CREATE DATABASE "${dbName}"`);
    console.log(`Database "${dbName}" created.`);
  }
} catch (error) {
  console.error("Failed to create database:", error);
  process.exitCode = 1;
} finally {
  await admin.end();
}
