import { cookies } from "next/headers";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { requireClinicalAccess } from "@/lib/clinical/access";
import { patientSessionCookieName, resolvePatientSession } from "@/lib/patients/session";
import { isSameOriginMutation, isUuid, readJsonObject, genericFailure } from "@/lib/http";
import { getTrustedRequestOrigin, getRequestSurface, isPathAllowed } from "@/lib/host-policy";
import { acquireProviderLease, providerLimitResponse } from "@/lib/assistant/provider-limits";
import { transcribePersianSpeech, synthesizePersianSpeech } from "@/lib/assistant/providers/azure-speech";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
function configured() { return process.env.ASSISTANT_SPEECH_PROVIDER === "azure" && Boolean(process.env.AZURE_SPEECH_KEY?.trim()) && /^[a-z0-9-]{2,40}$/i.test(process.env.AZURE_SPEECH_REGION ?? ""); }
async function authorize(request: Request, clinicId: string) {
  if (!isUuid(clinicId)) throw new AuthorizationError();
  const url = new URL(request.url), role = url.searchParams.get("role");
  const surface = getRequestSurface(request.headers.get("host") ?? url.host);
  if (!surface || !isPathAllowed(surface, url.pathname)) throw new AuthorizationError();
  if (role === "patient") {
    const token = (await cookies()).get(patientSessionCookieName())?.value;
    const patient = token ? await resolvePatientSession(token) : null;
    if (!patient || !token) throw new AuthorizationError();
    await requireClinicalAccess({ kind: "patient", token }, patient.id, clinicId, "read_records");
    return { kind: "patient" as const, patientAccountId: patient.id, clinicId };
  }
  const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist"]);
  if (role !== scope.role) throw new AuthorizationError();
  if (scope.role === "doctor") {
    const patientId = url.searchParams.get("patientId") ?? "", appointmentId = url.searchParams.get("appointmentId") ?? "";
    if (!isUuid(patientId) || !isUuid(appointmentId)) throw new AuthorizationError();
    await requireClinicalAccess(scope, patientId, clinicId, "read_records", undefined, false, { appointmentId, lock: false });
  }
  return { kind: "staff" as const, userId: scope.userId, clinicId };
}
export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try { await authorize(request, (await context.params).clinicId); return Response.json({ enabled: configured() }, { headers }); }
  catch { return genericFailure(403); }
}
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  const expected = getTrustedRequestOrigin(request);
  if (!expected || request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") return genericFailure(403);
  if (type !== "audio/wav" && !isSameOriginMutation(request)) return genericFailure(403);
  try {
    const actor = await authorize(request, (await context.params).clinicId);
    if (!configured()) return genericFailure(503);
    let payload: string | ArrayBuffer;
    if (type === "audio/wav") {
      if (Number(request.headers.get("content-length") ?? 0) > 1_000_044) return genericFailure(413);
      const reader = request.body?.getReader(); if (!reader) return genericFailure();
      const chunks: Uint8Array[] = []; let size = 0;
      while (true) { const item = await reader.read(); if (item.done) break; size += item.value.length; if (size > 1_000_044) { await reader.cancel(); return genericFailure(413); } chunks.push(item.value); }
      const bytes = Buffer.concat(chunks); if (bytes.length < 44 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") return genericFailure();
      payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    } else {
      const body = await readJsonObject(request, 16_384);
      if (!body || typeof body.text !== "string" || !body.text.trim() || body.text.length > 3000) return genericFailure();
      payload = body.text;
    }
    const lease = await acquireProviderLease({ actor, operation: typeof payload === "string" ? "speech_synthesize" : "speech_transcribe", payload, signal: request.signal });
    if (!lease.ok) return providerLimitResponse(lease);
    try {
      const config = { key: process.env.AZURE_SPEECH_KEY!, region: process.env.AZURE_SPEECH_REGION!, voice: process.env.AZURE_SPEECH_VOICE,
        fetchImpl: ((input, init) => fetch(input, { ...init, signal: AbortSignal.any([lease.signal, init?.signal ?? AbortSignal.timeout(20_000)]) })) as typeof fetch };
      if (typeof payload !== "string") return Response.json({ ok: true, text: await transcribePersianSpeech(payload, config) }, { headers });
      const audio = await synthesizePersianSpeech(payload, config);
      return new Response(new Uint8Array(audio), { headers: { ...headers, "Content-Type": "audio/mpeg" } });
    } finally { await lease.release(); }
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
