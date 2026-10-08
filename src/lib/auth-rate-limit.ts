import { isIP } from "node:net";
import { headers } from "next/headers";
import { consumePatientRateLimit } from "@/lib/patient-rate-limit";

type AuthFlow = "staff-login" | "platform-login" | "patient-login" | "patient-activation" | "patient-link" | "clinic-registration" | "clinic-invitation" | "staff-password-reset" | "patient-password-reset";
/** Atomic database windows work across workers. A global bucket also bounds identifier/IP spraying. */
export async function consumeAuthRateLimit(flow: AuthFlow, identifier: string): Promise<boolean> {
  if (!await consumePatientRateLimit(`auth:${flow}:global`, flow === "staff-login" ? 100 : 300)) return false;
  // Enable only behind a proxy that removes client-supplied X-Forwarded-For and writes the verified address.
  if (process.env.AUTH_TRUST_PROXY === "true") {
    const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
    if (!forwarded || !isIP(forwarded)) return false;
    if (!await consumePatientRateLimit(`auth:${flow}:ip:${forwarded}`, 30)) return false;
  }
  return consumePatientRateLimit(`auth:${flow}:identifier:${identifier}`, 5);
}
