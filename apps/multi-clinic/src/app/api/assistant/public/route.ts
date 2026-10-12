import { NextResponse } from "next/server";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";
import { getAssistantTools } from "@/lib/assistant/policy";
import { runPublicAssistantTool } from "@/lib/assistant/tools";
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  if (!(await canAttemptRateLimitedRequest(request, { scope: "public_assistant_ip", maximum: 60, windowMs: 60 * 60_000 }))) return genericFailure(429);
  const body = await readJsonObject(request, 2048);
  if (!body || !isUuid(String(body.clinicId ?? "")) || typeof body.tool !== "string" || !getAssistantTools("patient").some((tool) => tool.name === body.tool)) return genericFailure();
  try {
    if (!(await consumeAuthRateLimit({ scope: "public_assistant_clinic", identifier: String(body.clinicId), maximum: 120, windowMs: 60_000 }))) return genericFailure(429);
    const result = await runPublicAssistantTool(String(body.clinicId), body.tool as "public_services" | "available_times");
    return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(503); }
}
