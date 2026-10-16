import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fixture } from "./operations-fixture.mjs";

test("booking retries preserve verified session and exact intent key; changes and expired sessions recover", async () => {
  const module = await import("../src/lib/patients/booking-client.ts").catch(() => null);
  assert.ok(module, "booking client must preserve retry state");
  const calls = []; let attempts = 0, nextKey = 0, expire = false;
  const fetcher = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body), key: options.headers["idempotency-key"] });
    if (url.endsWith("/verify")) return Response.json({ ok: true, patient: { id: "verified-patient" } });
    if (url.endsWith("/request")) return Response.json({ message: "sent" });
    attempts++;
    if (attempts === 1) throw new Error("lost response");
    return expire ? Response.json({}, { status: 401 }) : Response.json({ appointment: { status: "confirmed", referenceCode: "REF" } });
  };
  const client = new module.BookingClient(fetcher, () => `intent-key-${++nextKey}`);
  const intent = { clinicId: "clinic", branchId: "branch", practitionerId: "doctor", serviceId: "service", start: "2030-01-01T06:00:00Z", consentVersion: "v1" };
  const identity = { mobile: "09123456789", code: "123456" };
  await assert.rejects(() => client.book(intent, identity), /lost response/);
  assert.equal(client.isVerified(identity.mobile), true);
  await client.book(intent, { ...identity, code: "" });
  assert.equal(calls.filter((x) => x.url.endsWith("/verify")).length, 1, "consumed OTP is never retried after booking/network failure");
  const bookings = calls.filter((x) => x.url === "/api/appointments");
  assert.equal(bookings[0].key, bookings[1].key, "lost responses reuse the exact booking key");
  await client.book({ ...intent, start: "2030-01-01T07:00:00Z" }, identity);
  assert.notEqual(calls.at(-1).key, bookings[0].key, "new selection gets a distinct key");
  client.changeMobile("09123456780"); assert.equal(client.isVerified(identity.mobile), false);
  await client.requestCode("09123456780"); await client.requestCode("09123456780");
  assert.equal(calls.filter((x) => x.url.endsWith("/request")).length, 2, "expired code can be resent");
  expire = true;
  await assert.rejects(() => client.book(intent, { mobile: "09123456780", code: "654321" }), /نشست|دوباره/);
  assert.equal(client.isVerified("09123456780"), false, "expired session returns to verification");
});

test("published clinic with zero practitioners retains contact form and optional service without reserving capacity", async () => {
  const markup = execFileSync(process.execPath, ["--import", "tsx", "-e", `const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {BookingFlow}=require('./src/components/booking-flow.tsx');console.log(renderToStaticMarkup(React.createElement(BookingFlow,{clinicId:'clinic',branches:[{id:'branch',name:'مرکزی',city:'تهران',address:'نشانی'}],combinations:[]})));`], { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
  assert.match(markup, /ثبت درخواست تماس/);
  assert.match(markup, /شماره همراه/);
  assert.match(markup, /اطلاعیهٔ حریم خصوصی/);
  const f = await fixture();
  process.env.PATIENT_PHONE_ENCRYPTION_KEY = "11".repeat(32);
  process.env.PATIENT_PHONE_LOOKUP_SECRET = "lookup-secret-at-least-32-characters";
  process.env.PATIENT_SESSION_SECRET = "patient-session-secret-at-least-32-chars";
  try {
    const route = await import("../src/app/api/appointment-requests/route.ts");
    const response = await route.POST(f.mutation("/api/appointment-requests", { clinicId: f.a, branchId: f.branchA, insurance: {base:"health",supplementary:"none"}, mobile: "09123456789", preferredTimes: ["صبح"], privacyConsent: true, consentVersion: "privacy-2026-01" }));
    assert.equal(response.status, 201); assert.equal((await f.d.query("SELECT insurance FROM appointment_requests")).rows[0].insurance.base,"health"); assert.equal((await f.d.query("SELECT count(*)::int AS n FROM appointments")).rows[0].n, 0);
    assert.equal((await f.d.query("SELECT service_id FROM appointment_requests")).rows[0].service_id, null);
  } finally { await f.d.close(); }
});

test("a mobile change during OTP verification cannot mark the replacement mobile verified or submit a booking", async () => {
  const { BookingClient } = await import("../src/lib/patients/booking-client.ts");
  let release, bookings = 0;
  const client = new BookingClient(async (url) => {
    if (url.endsWith("/verify")) return new Promise((resolve) => { release = resolve; });
    bookings++; return Response.json({ appointment: {} });
  });
  const pending = client.book({ clinicId: "clinic", branchId: "branch", practitionerId: "doctor", serviceId: "service", start: "2030-01-01T06:00:00Z", consentVersion: "v1" }, { mobile: "09123456789", code: "123456" });
  client.changeMobile("09123456780"); release(Response.json({ ok: true, patient: { id: "verified-patient" } }));
  await assert.rejects(() => pending, /شماره/);
  assert.equal(client.isVerified("09123456780"), false); assert.equal(bookings, 0);
});
