import "server-only";
import { getCurrentUser } from "./session";

// Keep database query parameters out of framework error logs for page rendering.
export async function getPageUser() {
  try { return await getCurrentUser(); }
  catch { throw new Error("Authentication service unavailable"); }
}
