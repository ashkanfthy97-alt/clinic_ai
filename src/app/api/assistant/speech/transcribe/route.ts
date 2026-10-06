import { transcribePersianSpeech } from "@/lib/assistant/providers/azure-speech";
import { isSameOriginPost, resolveAssistantContext } from "@/lib/assistant/request-context";
import { acquireProviderLease, providerLimitResponse } from "@/lib/assistant/provider-limits";

export const runtime = "nodejs";

async function readBounded(request: Request, max: number): Promise<ArrayBuffer | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.byteLength;
    if (total > max) { await reader.cancel(); return null; }
    chunks.push(part.value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result.buffer;
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginPost(request)) return Response.json({ ok: false }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const actor = await resolveAssistantContext();
  if (!actor.ok) return Response.json({ ok: false }, { status: actor.code === "unauthorized" ? 401 : 403, headers: { "Cache-Control": "no-store" } });
  const key = process.env.ASSISTANT_AZURE_SPEECH_KEY;
  const region = process.env.ASSISTANT_AZURE_SPEECH_REGION;
  if (!key || !region) return Response.json({ ok: false, code: "speech_unconfigured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("content-type")?.split(";")[0] !== "audio/wav") return Response.json({ ok: false }, { status: 415, headers: { "Cache-Control": "no-store" } });
  const audio = await readBounded(request, 5_000_000);
  if (!audio) return Response.json({ ok: false }, { status: 413, headers: { "Cache-Control": "no-store" } });
  const lease = await acquireProviderLease({ actor: actor.context.actor, operation: "transcribe", payload: audio, signal: request.signal });
  if (!lease.ok) return providerLimitResponse(lease);
  try {
    const text = await transcribePersianSpeech(audio, { key, region,
      fetchImpl: (url, init) => fetch(url, { ...init, signal: AbortSignal.any([lease.signal, ...(init?.signal ? [init.signal] : [])]) }),
    });
    return Response.json({ ok: true, text }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ ok: false, code: "speech_unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } }); }
  finally { await lease.release(); }
}
