import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantReadToolExecutor } from "../src/lib/assistant/tools/reads.ts";

function makeHarness() {
  const reads = [];
  const audits = [];
  return {
    reads,
    audits,
    executor: createAssistantReadToolExecutor({
      read: async (tool, args) => {
        reads.push({ tool, args });
        if (tool.tool === "patient.getDentalChart") return { teeth: [{ fdiNumber: 11 }], passwordHash: "must-not-leak", patientAccountId: 88 };
        return { ok: true };
      },
      audit: async (event) => audits.push(event),
    }),
  };
}

test("patient read derives its patient id from the authenticated actor", async () => {
  const harness = makeHarness();
  const result = await harness.executor(
    { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } },
    "patient.getDentalChart",
    {},
  );
  assert.equal(result.ok, true);
  assert.deepEqual(harness.reads[0], {
    tool: { tool: "patient.getDentalChart", input: {} },
    args: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 },
  });
});

test("patient-supplied patient ids and staff-only reads are rejected and audited", async () => {
  const harness = makeHarness();
  const actor = { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 };
  assert.deepEqual(await harness.executor({ actor }, "patient.getDentalChart", { patientId: 43 }), { ok: false, code: "invalid_input" });
  assert.deepEqual(await harness.executor({ actor }, "staff.getPatientRecord", { patientId: 43 }), { ok: false, code: "forbidden" });
  assert.equal(harness.reads.length, 0);
  assert.deepEqual(harness.audits.map(({ outcome }) => outcome), ["invalid_input", "forbidden"]);
});

test("staff can request a clinical record by patient id", async () => {
  const harness = makeHarness();
  const result = await harness.executor(
    { actor: { kind: "staff", userId: 3, clinicId: 5, role: "receptionist" } },
    "staff.getPatientRecord",
    { patientId: 42 },
  );
  assert.equal(result.ok, true);
  assert.equal(harness.reads[0].tool.input.patientId, 42);
});

test("sensitive credential fields are removed from tool results and audit events contain no read values", async () => {
  const harness = makeHarness();
  const result = await harness.executor(
    { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } },
    "patient.getDentalChart",
    {},
  );
  assert.equal(result.ok, true);
  assert.equal(JSON.stringify(result).includes("must-not-leak"), false);
  assert.equal(JSON.stringify(result).includes("patientAccountId"), false);
  assert.equal(JSON.stringify(harness.audits).includes("must-not-leak"), false);
  assert.equal(JSON.stringify(harness.audits).includes("teeth"), false);
  assert.equal(harness.audits[0].targetId, 42);
});

test("invalid search inputs are rejected before querying", async () => {
  const harness = makeHarness();
  const result = await harness.executor(
    { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } },
    "staff.searchPatients",
    { query: "x", limit: 1000, includeInactive: true },
  );
  assert.deepEqual(result, { ok: false, code: "invalid_input" });
  assert.equal(harness.reads.length, 0);
});
