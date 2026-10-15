import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import ts from "typescript";
import { readFileSync } from "node:fs";

function harness({ fail = false, reject = false } = {}) {
  const stats = { called: 0, released: 0, authorized: 0 };
  class AuthorizationError extends Error {}
  const dependencies = {
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
    "@/lib/auth/authorization": { AuthorizationError, requireClinicMembership: async clinicId => ({ clinicId, userId: "staff-1", role: "receptionist" }) },
    "@/lib/clinical/access": { requireClinicalAccess: async () => { stats.authorized++; } },
    "@/lib/patients/session": { patientSessionCookieName: () => "patient", resolvePatientSession: async () => null },
    "@/lib/http": { isSameOriginMutation: () => true, isUuid: () => true, readJsonObject: request => request.json(), genericFailure: (status = 400) => Response.json({ error: "safe" }, { status }) },
    "@/lib/host-policy": { getTrustedRequestOrigin: () => "http://my.clinic.localhost:3100", getRequestSurface: () => "clinic", isPathAllowed: () => true },
    "@/lib/assistant/provider-limits": {
      acquireProviderLease: async () => reject ? { ok: false } : { ok: true, signal: new AbortController().signal, release: async () => { stats.released++; } },
      providerLimitResponse: () => new Response(null, { status: 429 }),
    },
    "@/lib/assistant/providers/azure-speech": {
      synthesizePersianSpeech: async () => { stats.called++; if (fail) throw new Error("sensitive provider details"); return new Uint8Array([1, 2]); },
      transcribePersianSpeech: async () => { stats.called++; return "متن قابل بازبینی"; },
    },
  };
  const source = readFileSync(new URL("../src/app/api/clinics/[clinicId]/assistant/speech/route.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: name => dependencies[name], Buffer, URL, Response, AbortSignal, fetch: () => { throw new Error("Live network forbidden in this test"); }, process: { env: { ASSISTANT_SPEECH_PROVIDER: "azure", AZURE_SPEECH_KEY: "mock-key-not-real", AZURE_SPEECH_REGION: "eastus" } } });
  return { route: module.exports, stats };
}

for (const type of ["application/json", "audio/wav"]) test(`configured speech ${type} uses mocked provider and releases lease`, async () => {
  const h = harness();
  const wav = Buffer.alloc(50); wav.write("RIFF"); wav.write("WAVE", 8);
  const request = new Request("http://my.clinic.localhost:3100/api/clinics/id/assistant/speech?role=receptionist", { method: "POST", headers: { origin: "http://my.clinic.localhost:3100", "content-type": type }, body: type === "audio/wav" ? wav : JSON.stringify({ text: "سلام" }) });
  const response = await h.route.POST(request, { params: Promise.resolve({ clinicId: "id" }) });
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(h.stats.called, 1); assert.equal(h.stats.released, 1);
});

test("mock provider error releases capacity; denied admission never calls provider", async () => {
  for (const options of [{ fail: true }, { reject: true }]) {
    const h = harness(options);
    const request = new Request("http://my.clinic.localhost:3100/api/clinics/id/assistant/speech?role=receptionist", { method: "POST", headers: { origin: "http://my.clinic.localhost:3100", "content-type": "application/json" }, body: JSON.stringify({ text: "سلام" }) });
    const response = await h.route.POST(request, { params: Promise.resolve({ clinicId: "id" }) });
    assert.equal(response.status, options.reject ? 429 : 503);
    assert.equal(h.stats.called, options.reject ? 0 : 1); assert.equal(h.stats.released, options.reject ? 0 : 1);
    assert.doesNotMatch(await response.text(), /sensitive/);
  }
});
