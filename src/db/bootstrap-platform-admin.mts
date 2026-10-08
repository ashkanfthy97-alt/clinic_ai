import "./env.mts";
import { db } from "./index";
import { bootstrapFirstPlatformAdmin } from "@/lib/platform-bootstrap";

const email = process.argv[2];
const result = await bootstrapFirstPlatformAdmin(db, email);
if (!result.ok) {
  console.error(result.code === "already_initialized" ? "One-time Super Admin bootstrap has already been used." : result.code === "not_eligible" ? "No active clinic owner matched the supplied identity." : "Bootstrap could not be completed.");
  process.exitCode = 1;
} else {
  console.log("One-time Super Admin bootstrap completed for the explicitly selected existing clinic owner.");
}
await db.$client.end();
