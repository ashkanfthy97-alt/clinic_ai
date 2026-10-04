import { config } from "dotenv";

// Load .env.local (Next.js convention) before reading DATABASE_URL.
config({ path: ".env.local", quiet: true });

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
