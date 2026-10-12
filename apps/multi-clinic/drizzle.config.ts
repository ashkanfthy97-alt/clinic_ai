import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local", quiet: true });

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    // Generation is offline. The migration runner still requires a real URL.
    url: process.env.DATABASE_URL ?? "postgresql://localhost/network_health",
  },
});
