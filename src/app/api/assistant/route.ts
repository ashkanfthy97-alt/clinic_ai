import { randomUUID } from "node:crypto";

import type { ConversationProvider } from "@/lib/assistant/providers/contracts";
import { createOpenAIResponsesProvider } from "@/lib/assistant/providers/openai-responses";
import { createAssistantOrchestrator } from "@/lib/assistant/orchestrator";
import { isSameOriginPost, resolveAssistantContext } from "@/lib/assistant/request-context";
import { acquireProviderLease, providerLimitResponse } from "@/lib/assistant/provider-limits";

export const runtime = "nodejs";

function getConfiguredProvider(): ConversationProvider | null {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.ASSISTANT_OPENAI_MODEL;
  if (!apiKey || !model) return null;
  try { return createOpenAIResponsesProvider({ apiKey, model }); } catch { return null; }
}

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
  if (!isSameOriginPost(request)) return Response.json({ ok: false, code: "invalid_origin" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const resolved = await resolveAssistantContext();
  if (!resolved.ok) return Response.json({ ok: false, code: resolved.code }, { status: resolved.code === "unauthorized" ? 401 : resolved.code === "ambiguous_identity" ? 403 : 503, headers: { "Cache-Control": "no-store" } });

  const raw = await readBoundedBody(request, 8_192);
  if (!raw) return Response.json({ ok: false, code: "invalid_input" }, { status: 413, headers: { "Cache-Control": "no-store" } });
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const data = body as Record<string, unknown>;
  if (Object.keys(data).some((key) => key !== "message" && key !== "requestId") || typeof data.message !== "string" || !data.message.trim() || data.message.length > 4_000 || (data.requestId !== undefined && (typeof data.requestId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(data.requestId)))) {
    return Response.json({ ok: false, code: "invalid_input" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const provider = getConfiguredProvider();
  if (!provider) return Response.json({ ok: false, code: "assistant_unconfigured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const context = resolved.context;
  const requestId = typeof data.requestId === "string" ? data.requestId : randomUUID();
  const lease = await acquireProviderLease({ actor: context.actor, operation: "assistant", requestId, payload: data.message.trim(), signal: request.signal });
  if (!lease.ok) return providerLimitResponse(lease);
  const pendingProviderWork = new Set<Promise<unknown>>();
  const orchestrate = createAssistantOrchestrator({
    async *streamTurn(input, signal) {
      const iterator = provider.streamTurn(input, AbortSignal.any([signal, lease.signal]))[Symbol.asyncIterator]();
      while (true) {
        const pending = Promise.resolve(iterator.next());
        pendingProviderWork.add(pending);
        let next;
        try { next = await pending; } finally { pendingProviderWork.delete(pending); }
        if (lease.signal.aborted) throw new Error("cancelled");
        if (next.done) return;
        yield next.value;
      }
    },
  });
  const encoder = new TextEncoder();
  let cancelled = false;
  let pumping: Promise<void> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      pumping = (async () => {
        try {
          for await (const event of orchestrate({ context, message: data.message as string, requestId })) {
            if (cancelled || lease.signal.aborted) break;
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          }
        } catch {
          if (!cancelled && !lease.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify({ type: "error", requestId, code: "provider_error" })}\n`));
        } finally {
          lease.cancel();
          // The orchestrator can time out before its pending iterator settles.
          // Hold database capacity until the aborted provider fetch has stopped.
          await Promise.allSettled([...pendingProviderWork]);
          await lease.release();
          if (!cancelled) controller.close();
        }
      })();
      return pumping;
    },
    async cancel() {
      cancelled = true;
      lease.cancel();
      await pumping;
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
