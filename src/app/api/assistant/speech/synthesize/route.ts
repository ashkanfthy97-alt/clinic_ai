import { synthesizePersianSpeech } from "@/lib/assistant/providers/azure-speech";
import { isSameOriginPost, resolveAssistantContext } from "@/lib/assistant/request-context";
import { acquireProviderLease, providerLimitResponse } from "@/lib/assistant/provider-limits";

export const runtime = "nodejs";

async function readBoundedText(request: Request, maximum: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > maximum) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    size += item.value.byteLength;
    if (size > maximum) { await reader.cancel(); return null; }
    chunks.push(item.value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginPost(request)) return Response.json({ ok: false }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const actor = await resolveAssistantContext();
  if (!actor.ok) return Response.json({ ok: false }, { status: actor.code === "unauthorized" ? 401 : 403, headers: { "Cache-Control": "no-store" } });
  const key = process.env.ASSISTANT_AZURE_SPEECH_KEY;
  const region = process.env.ASSISTANT_AZURE_SPEECH_REGION;
  if (!key || !region) return Response.json({ ok: false, code: "speech_unconfigured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const raw = await readBoundedText(request, 12_000);
  if (!raw) return Response.json({ ok: false }, { status: 413, headers: { "Cache-Control": "no-store" } });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return Response.json({ ok: false }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "text") || typeof (body as { text?: unknown }).text !== "string" || !(body as { text: string }).text.trim() || (body as { text: string }).text.length > 3_000) return Response.json({ ok: false }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const text = (body as { text: string }).text.trim();
  const lease = await acquireProviderLease({ actor: actor.context.actor, operation: "synthesize", payload: text, signal: request.signal });
  if (!lease.ok) return providerLimitResponse(lease);
  try {
    const bytes = await synthesizePersianSpeech(text, { key, region, voice: process.env.ASSISTANT_AZURE_SPEECH_VOICE,
      fetchImpl: (url, init) => fetch(url, { ...init, signal: AbortSignal.any([lease.signal, ...(init?.signal ? [init.signal] : [])]) }),
    });
    const audio = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return Response.json({ ok: false, code: "speech_unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } }); }
  finally { await lease.release(); }
}
