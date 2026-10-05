import { isAssistantToolAllowed, type AssistantToolName } from "@/lib/assistant/policy";
import { cancelAssistantWrite, confirmAssistantWrite } from "@/lib/assistant/tools/writes";
import { isSameOriginPost, resolveAssistantContext } from "@/lib/assistant/request-context";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

async function readBoundedBody(request: Request, maxBytes: number): Promise<string | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(merged);
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginPost(request)) return Response.json({ ok: false, code: "invalid_origin" }, { status: 403, headers: noStore });
  const resolved = await resolveAssistantContext();
  if (!resolved.ok) return Response.json({ ok: false, code: resolved.code }, { status: resolved.code === "unauthorized" ? 401 : resolved.code === "ambiguous_identity" ? 403 : 503, headers: noStore });

  const raw = await readBoundedBody(request, 16_384);
  if (!raw) return Response.json({ ok: false, code: "invalid_input" }, { status: 413, headers: noStore });
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: noStore });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: noStore });
  const data = body as Record<string, unknown>;

  if (data.action === "cancel") {
    if (Object.keys(data).some((key) => key !== "action" && key !== "confirmationId") || typeof data.confirmationId !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(data.confirmationId)) {
      return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: noStore });
    }
    const result = await cancelAssistantWrite(resolved.context, data.confirmationId);
    return Response.json({ ok: result.ok, result: result.ok ? result.data : undefined, code: result.ok ? undefined : result.code }, { status: result.ok ? 200 : 400, headers: noStore });
  }

  if (data.action !== "confirm" || Object.keys(data).some((key) => !["action", "confirmationId", "tool", "input"].includes(key)) || typeof data.confirmationId !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(data.confirmationId) || typeof data.tool !== "string" || !isAssistantToolAllowed(resolved.context.actor.kind === "patient" ? "patient" : resolved.context.actor.role, data.tool as AssistantToolName) || !("input" in data)) {
    return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: noStore });
  }

  const result = await confirmAssistantWrite(resolved.context, data.confirmationId, data.tool as AssistantToolName, data.input);
  return Response.json({ ok: result.ok, result: result.ok ? result.data : undefined, code: result.ok ? undefined : result.code }, { status: result.ok ? 200 : 400, headers: noStore });
}
