import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";

test("speech fails closed across clinic, role, encounter, origin and disabled provider", { concurrency: false }, async () => {
  const f = await fixture();
  const previous = process.env.ASSISTANT_SPEECH_PROVIDER;
  delete process.env.ASSISTANT_SPEECH_PROVIDER;
  try {
    const route = await import("../src/app/api/clinics/[clinicId]/assistant/speech/route.ts");
    async function call(role, cookie, clinicId = f.a, origin, host = "my.clinic.localhost:3100") {
      const initial = f.mutation(`/api/clinics/${clinicId}/assistant/speech?role=${role}`, { text: "سلام" }, cookie);
      const request = new Request(initial.url.replace("localhost:3100", host), initial);
      request.headers.set("origin", `http://${host}`);
      if (origin) request.headers.set("origin", origin);
      return f.withRequest(request, () => route.POST(request, { params: Promise.resolve({ clinicId }) }));
    }
    assert.equal((await call("receptionist", f.receptionist.cookie)).status, 503);
    assert.equal((await call("receptionist", f.receptionist.cookie, f.b)).status, 403);
    assert.equal((await call("doctor", f.receptionist.cookie)).status, 403);
    assert.equal((await call("doctor", f.doctor.cookie)).status, 403);
    assert.equal((await call("patient", f.receptionist.cookie)).status, 403);
    assert.equal((await call("receptionist", f.receptionist.cookie, f.a, "https://attacker.example")).status, 403);
    assert.equal((await call("receptionist", "")).status, 403);
    for (const host of ["manager.localhost:3100", "public.localhost:3100"]) {
      assert.equal((await call("receptionist", f.receptionist.cookie, f.a, undefined, host)).status, 403);
      const request = new Request(`http://${host}/api/clinics/${f.a}/assistant/speech?role=receptionist`, { headers: { cookie: f.receptionist.cookie } });
      const response = await f.withRequest(request, () => route.GET(request, { params: Promise.resolve({ clinicId: f.a }) }));
      assert.equal(response.status, 403);
    }
    const statusRequest = new Request(`http://my.clinic.localhost:3100/api/clinics/${f.a}/assistant/speech?role=receptionist`, { headers: { cookie: f.receptionist.cookie } });
    const status = await f.withRequest(statusRequest, () => route.GET(statusRequest, { params: Promise.resolve({ clinicId: f.a }) }));
    assert.equal(status.status, 200);
    assert.equal((await status.json()).enabled, false);
    assert.equal(status.headers.get("cache-control"), "no-store");
  } finally {
    if (previous === undefined) delete process.env.ASSISTANT_SPEECH_PROVIDER; else process.env.ASSISTANT_SPEECH_PROVIDER = previous;
    await f.d.close();
  }
});
