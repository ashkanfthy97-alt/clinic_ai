import { config } from "dotenv";
import { spawnSync } from "node:child_process";
config({ path: ".env.local", quiet: true });
let target = process.env.LOCAL_TEST_DATABASE_URL;
if (!target) {
  const local = new URL(process.env.DATABASE_URL ?? "postgresql://invalid");
  if (process.env.LOCAL_DEMO_MODE !== "true" || local.hostname !== "127.0.0.1" || local.port !== "55432" || local.pathname !== "/clinicai_local") throw new Error("An explicit isolated local test database is required.");
  local.pathname = "/clinicai_concurrency_test";
  target = local.href;
}
const childEnvironment = { ...process.env, LOCAL_TEST_DATABASE_URL: target };
delete childEnvironment.DATABASE_URL;
delete childEnvironment.TEST_DATABASE_URL;
const result = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "--test", "tests/postgres-concurrency.test.mjs", "tests/postgres-onboarding-concurrency.test.mjs", "tests/assistant-provider-limits-db.test.mjs", "tests/google-postgres-concurrency.test.mjs", "tests/google-manager-postgres-concurrency.test.mjs", "tests/mfa-enrollment-postgres-concurrency.test.mjs"], { env: childEnvironment, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
