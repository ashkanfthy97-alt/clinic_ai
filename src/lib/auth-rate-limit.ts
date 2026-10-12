import { headers } from "next/headers";
import { consumePatientRateLimit } from "@/lib/patient-rate-limit";
import { getTrustedClientIp } from "@/lib/client-ip";

type AuthFlow = "staff-login" | "platform-login" | "patient-login" | "patient-activation" | "patient-link" | "clinic-registration" | "clinic-invitation" | "staff-password-reset" | "patient-password-reset";
/** Atomic database windows work across workers. A global bucket also bounds identifier/IP spraying. */
export async function consumeAuthRateLimit(flow: AuthFlow, identifier: string): Promise<boolean> {
  let clientIp: string | null = null;
  if (process.env.AUTH_TRUST_PROXY === "true") {
    clientIp = getTrustedClientIp((await headers()).get("x-forwarded-for"));
    if (!clientIp) return false;
  }
  if (!await consumePatientRateLimit(`auth:${flow}:global`, flow === "staff-login" ? 100 : 300)) return false;
  if (clientIp && !await consumePatientRateLimit(`auth:${flow}:ip:${clientIp}`, 30)) return false;
  return consumePatientRateLimit(`auth:${flow}:identifier:${identifier}`, 5);
}
