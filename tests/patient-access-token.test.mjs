import assert from "node:assert/strict";
import test from "node:test";

import { hashPatientToken, isPatientTokenUsable, makePatientToken, patientTokenExpiry } from "../src/lib/patient-access-token-rules.ts";

test("creates an opaque token and stores only its one-way hash", () => {
  const raw = makePatientToken();
  assert.ok(raw.length >= 40);
  assert.notEqual(hashPatientToken(raw), raw);
  assert.equal(hashPatientToken(raw).length, 64);
});

test("sets an exact twenty-four-hour expiry and rejects used or expired links", () => {
  const now = new Date("2026-10-03T00:00:00Z");
  const expiresAt = patientTokenExpiry(now);
  assert.equal(expiresAt.toISOString(), "2026-10-04T00:00:00.000Z");
  assert.equal(isPatientTokenUsable({ expiresAt, consumedAt: null }, now), true);
  assert.equal(isPatientTokenUsable({ expiresAt, consumedAt: new Date() }, now), false);
  assert.equal(isPatientTokenUsable({ expiresAt: now, consumedAt: null }, now), false);
});
