import assert from "node:assert/strict";
import test from "node:test";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

const databaseUrl = process.env.CLINICAI_TEST_DATABASE_URL;
const httpUrl = process.env.CLINICAI_TEST_HTTP_URL;
const enabled = Boolean(databaseUrl && httpUrl);
if (enabled) {
  const database = new URL(databaseUrl), web = new URL(httpUrl);
  if (!["127.0.0.1", "localhost"].includes(database.hostname) || !database.pathname.endsWith("_test") || !["127.0.0.1", "localhost"].includes(web.hostname)) throw new Error("HTTP regression requires isolated local app and *_test database");
  if (!process.env.SESSION_SECRET) throw new Error("Synthetic HTTP server session secret must be supplied explicitly");
}

test("production HTTP and RSC protected responses never disclose synthetic patient data without valid staff identity", { skip: !enabled }, async (t) => {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 3000 });
  const suffix = randomUUID();
  const name = `PRIVATE_HTTP_${suffix.replaceAll("-", "")}`;
  const alert = `PRIVATE_ALERT_${suffix.replaceAll("-", "")}`;
  const passwordHash = "synthetic-http-password-hash";
  const patientPasswordHash = "synthetic-http-patient-password-hash";
  const { rows: [user] } = await pool.query("INSERT INTO users(email, full_name, role, password_hash) VALUES ($1, $2, 'doctor', $3) RETURNING id", [`${suffix}@http.invalid`, "پزشک آزمایشی HTTP", passwordHash]);
  const { rows: [patient] } = await pool.query("INSERT INTO patients(code, first_name, last_name, phone, notes) VALUES ($1, $2, $3, $4, $5) RETURNING id", [`H-${suffix.slice(0, 12)}`, name, "بیمار آزمایشی", "09120000000", alert]);
  const otherName = `OTHER_PRIVATE_${suffix.replaceAll("-", "")}`;
  const otherAlert = `OTHER_ALERT_${suffix.replaceAll("-", "")}`;
  const { rows: [otherPatient] } = await pool.query("INSERT INTO patients(code, first_name, last_name, phone, notes) VALUES ($1, $2, $3, $4, $5) RETURNING id", [`O-${suffix.slice(0, 12)}`, otherName, "بیمار دوم آزمایشی", "09120000001", otherAlert]);
  await pool.query("INSERT INTO medical_histories(patient_id, alerts) VALUES ($1, $2)", [patient.id, alert]);
  const { rows: [patientAccount] } = await pool.query("INSERT INTO patient_accounts(patient_id, password_hash, activated_at) VALUES ($1, $2, now()) RETURNING id", [patient.id, patientPasswordHash]);
  const paths = ["/patients", `/patients/${patient.id}`, `/patients/${patient.id}/chart`, `/patients/${patient.id}/treatments`, `/patients/${patient.id}/appointments`, "/appointments", "/dashboard", "/availability"];
  const patientPaths = ["/portal", "/portal/appointments", "/portal/calendar", "/portal/chart", `/patients/${otherPatient.id}`, `/patients/${otherPatient.id}/chart`, `/patients/${otherPatient.id}/treatments`, `/patients/${otherPatient.id}/appointments`];
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  async function sessionCookie(issuedAt = Date.now(), expiresAt = issuedAt + 12 * 3600000) {
    const token = randomBytes(32).toString("base64url");
    await pool.query("INSERT INTO staff_sessions(user_id, token_hash, password_fingerprint, expires_at) VALUES ($1, $2, $3, $4)", [user.id, hash(token), hash(passwordHash), new Date(expiresAt)]);
    const payload = Buffer.from(JSON.stringify({ token, issuedAt, expiresAt })).toString("base64url");
    return { token, cookie: `clinic_session=${payload}.${createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url")}` };
  }
  async function patientSessionCookie(issuedAt = Date.now(), expiresAt = issuedAt + 12 * 3600000) {
    const token = randomBytes(32).toString("base64url");
    await pool.query("INSERT INTO patient_sessions(patient_account_id, token_hash, password_fingerprint, expires_at) VALUES ($1, $2, $3, $4)", [patientAccount.id, hash(token), hash(patientPasswordHash), new Date(expiresAt)]);
    const payload = Buffer.from(JSON.stringify({ token, authMethod: "password", issuedAt, expiresAt })).toString("base64url");
    return { token, cookie: `clinic_patient_session=${payload}.${createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url")}` };
  }
  async function request(path, cookie, rsc = false) {
    const headers = cookie ? { Cookie: cookie } : {};
    if (rsc) {
      headers.RSC = "1";
      headers["Next-Router-State-Tree"] = encodeURIComponent(JSON.stringify(["", { children: ["(app)", { children: ["patients", {}, null, "refetch"] }] }]));
    }
    let url = new URL(path, httpUrl);
    let body = "", response;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(10000) });
      body += await response.text();
      const location = response.headers.get("location");
      if (response.status !== 307 || !location) break;
      const next = new URL(location, url);
      if (next.origin !== url.origin || next.pathname !== url.pathname || !next.searchParams.has("_rsc")) break;
      url = next;
    }
    return { status: response.status, body };
  }
  async function assertBlocked(cookie) {
    for (const path of paths) for (const rsc of [false, true]) {
      const response = await request(path, cookie, rsc);
      assert.equal(response.body.includes(name), false, `${path} ${rsc ? "RSC" : "HTTP"} disclosed identity`);
      assert.equal(response.body.includes(alert), false, `${path} ${rsc ? "RSC" : "HTTP"} disclosed clinical data`);
    }
  }
  async function assertPatientBlocked(cookie) {
    for (const path of patientPaths) {
      const response = await request(path, cookie);
      for (const marker of [name, alert, otherName, otherAlert]) {
        assert.equal(response.body.includes(marker), false, `${path} disclosed patient data without a valid patient identity`);
      }
    }
  }
  try {
    await t.test("positive control: authenticated staff can read synthetic patient identity", async () => {
      const valid = await sessionCookie();
      const response = await request("/patients", valid.cookie);
      assert.equal(response.status, 200);
      assert.ok(response.body.includes(name), "Positive control must actually render protected data");
    });
    await t.test("missing, fake and malformed cookies: HTTP, RSC and redirect bodies", async () => {
      for (const cookie of [undefined, "clinic_session=x", "clinic_session=broken.signature.extra"]) await assertBlocked(cookie);
    });
    await t.test("expired and tampered signed cookies cannot read protected data", async () => {
      const expired = await sessionCookie(Date.now() - 13 * 3600000);
      await assertBlocked(expired.cookie);
      const valid = await sessionCookie();
      await assertBlocked(valid.cookie.slice(0, -1) + "!");
    });
    await t.test("inactive staff cannot read protected data", async () => {
      const valid = await sessionCookie();
      await pool.query("UPDATE users SET is_active = false WHERE id = $1", [user.id]);
      try { await assertBlocked(valid.cookie); }
      finally { await pool.query("UPDATE users SET is_active = true WHERE id = $1", [user.id]); }
    });
    await t.test("HTTP logout revokes copied cookie; replay through HTTP and RSC is blocked", async () => {
      const valid = await sessionCookie();
      const response = await fetch(new URL("/api/auth/logout", httpUrl), { method: "POST", headers: { Cookie: valid.cookie, Origin: new URL(httpUrl).origin }, redirect: "manual" });
      assert.equal(response.status, 303);
      await assertBlocked(valid.cookie);
    });
    await t.test("deleted staff account cannot replay a previously valid cookie", async () => {
      const valid = await sessionCookie();
      await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
      await assertBlocked(valid.cookie);
    });
    await t.test("patient portal works for its own session and never exposes another patient", async () => {
      const valid = await patientSessionCookie();
      const response = await request("/portal", valid.cookie);
      assert.equal(response.status, 200);
      assert.ok(response.body.includes(name), "Authenticated patient must see their own portal identity");
      for (const path of patientPaths.slice(1)) {
        const page = await request(path, valid.cookie);
        assert.ok([200, 307, 308].includes(page.status), `${path} returned an unexpected response`);
        assert.equal(page.body.includes(otherName), false, `${path} exposed another patient's identity`);
        assert.equal(page.body.includes(otherAlert), false, `${path} exposed another patient's clinical alert`);
      }
      await assertPatientBlocked("clinic_patient_session=x");
      await assertPatientBlocked("clinic_patient_session=broken.signature.extra");
      await assertPatientBlocked(`clinic_session=${valid.cookie.split("=")[1]}`);
    });
    await t.test("expired, tampered and revoked patient sessions cannot render portal data", async () => {
      const expired = await patientSessionCookie(Date.now() - 13 * 3600000);
      await assertPatientBlocked(expired.cookie);
      const valid = await patientSessionCookie();
      await assertPatientBlocked(valid.cookie.slice(0, -1) + "!");
      await pool.query("UPDATE patient_sessions SET revoked_at = now() WHERE token_hash = $1", [hash(valid.token)]);
      await assertPatientBlocked(valid.cookie);
    });
  } finally {
    await pool.query("DELETE FROM patients WHERE id = $1", [otherPatient.id]);
    await pool.query("DELETE FROM patients WHERE id = $1", [patient.id]);
    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
    await pool.end();
  }
});
