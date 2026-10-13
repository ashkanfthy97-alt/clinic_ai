import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation } from "./helpers.mjs";
test("same-origin patient logout expires cookie and revokes session for private reads", async () => {
  const d = await testDatabase();
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  try {
    const [{ id }] = (await d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES ('encrypted','logout') RETURNING id")).rows;
    const sessions = await import("../src/lib/patients/session.ts"), session = await sessions.createPatientSession(id);
    const cookie = `${sessions.patientSessionCookieName()}=${session.token}`;
    const logout = await import("../src/app/api/patient/logout/route.ts").catch(() => null);
    assert.ok(logout, "patient logout handler must exist");
    const bad = mutation("/api/patient/logout", {}, cookie); bad.headers.set("origin", "https://elsewhere.test");
    assert.equal((await logout.POST(bad)).status, 403); assert.ok(await sessions.resolvePatientSession(session.token));
    const response = await logout.POST(mutation("/api/patient/logout", {}, cookie));
    assert.equal(response.status, 200); assert.match(response.headers.get("set-cookie"), /Max-Age=0|Expires=Thu, 01 Jan 1970/i);
    assert.equal(await sessions.resolvePatientSession(session.token), null);
    const route = await import("../src/app/api/appointments/route.ts");
    assert.equal((await route.GET(new Request("http://localhost:3100/api/appointments", { headers: { cookie } }))).status, 401);
  } finally { await d.close(); }
});
