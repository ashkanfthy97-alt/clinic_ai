import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantReadToolExecutor } from "../src/lib/assistant/tools/reads.ts";
import { createAssistantWriteTools } from "../src/lib/assistant/tools/writes.ts";
import { getAssistantToolsForRole } from "../src/lib/assistant/policy.ts";

function writeHarness() {
  const calls = { proposed: [], mutations: [], audits: [] };
  const approvals = new Map();
  let nextId = 0;
  const tools = createAssistantWriteTools({
    preview: async (actor, tool, input) => {
      calls.proposed.push({ actor, tool, input });
      return { before: { status: "current" }, after: input, summary: "پیش‌نمایش" };
    },
    createConfirmation: async (actor, role, tool, payload) => {
      const confirmationId = `approval-${++nextId}`;
      approvals.set(confirmationId, { actor: structuredClone(actor), role, tool, payload, consumed: false });
      return { confirmationId, expiresAt: new Date(Date.now() + 300_000) };
    },
    executeConfirmed: async ({ actor, confirmationId, role, tool }, prepare) => {
      const prepared = await prepare();
      if (!prepared) return null;
      const payload = prepared.payload;
      const approval = approvals.get(confirmationId);
      if (!approval || approval.consumed || JSON.stringify(approval.actor) !== JSON.stringify(actor) || approval.role !== role || approval.tool !== tool || JSON.stringify(approval.payload) !== JSON.stringify(payload)) return null;
      approval.consumed = true;
      return prepared.mutate();
    },
    mutate: async (_actor, tool, input) => {
      calls.mutations.push({ tool, input });
      return { saved: true };
    },
    audit: async (event) => calls.audits.push(event),
  });
  return { calls, tools };
}

const futureStart = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
const staffWrites = [
  ["staff.updatePatientProfile", { patientId: 42, firstName: "مریم" }],
  ["staff.updateMedicalHistory", { patientId: 42, allergies: "پنی‌سیلین" }],
  ["staff.updatePatientNote", { patientId: 42, notes: "پیگیری درمان" }],
  ["staff.updateDentalChart", { patientId: 42, fdiNumber: 11, status: "healthy", note: "" }],
  ["staff.createTreatment", { patientId: 42, dentistId: 3, procedure: "ترمیم", toothRef: 11 }],
  ["staff.updateTreatment", { treatmentId: 8, procedure: "ترمیم" }],
  ["staff.completeTreatment", { patientId: 42, dentistId: 3, procedure: "ترمیم", toothRef: 11 }],
  ["staff.createAppointment", { patientId: 42, dentistId: 3, startAt: futureStart, reason: "معاینه" }],
  ["staff.updateAppointment", { appointmentId: 9, reason: "پیگیری" }],
  ["staff.cancelAppointment", { appointmentId: 9, reason: "لغو" }],
  ["staff.updateDoctorAvailability", { doctorId: 3, workingDays: [], weeklyAbsences: [] }],
];

test("doctor and receptionist retain the approved clinical and operational scope", () => {
  assert.deepEqual(getAssistantToolsForRole("doctor"), getAssistantToolsForRole("receptionist"));
  assert.ok(getAssistantToolsForRole("doctor").includes("staff.getPatientRecord"));
  assert.ok(getAssistantToolsForRole("receptionist").includes("staff.updateMedicalHistory"));
  assert.ok(getAssistantToolsForRole("receptionist").includes("staff.updateDentalChart"));
});

test("both staff roles can read a clinical record and must confirm each record change", async () => {
  for (const role of ["doctor", "receptionist"]) {
    const targetReads = [];
    const read = createAssistantReadToolExecutor({
      read: async (request, actor) => { targetReads.push({ request, actor }); return { patientId: request.input.patientId, medicalHistory: { allergies: "ثبت‌شده" } }; },
      audit: async () => {},
    });
    const actor = { kind: "staff", userId: role === "doctor" ? 3 : 4, clinicId: 5, role };
    const record = await read({ actor }, "staff.getPatientRecord", { patientId: 42 });
    assert.equal(record.ok, true);
    assert.equal(targetReads[0].request.input.patientId, 42);

    const h = writeHarness();
    for (const [tool, input] of staffWrites) {
      const mutationsBefore = h.calls.mutations.length;
      const proposal = await h.tools.propose({ actor }, tool, input);
      assert.equal(proposal.ok, true, `${role} may propose ${tool}`);
      assert.equal(h.calls.mutations.length, mutationsBefore, `${role} cannot mutate before confirmation`);
      const result = await h.tools.confirm({ actor }, proposal.confirmationId, tool, input);
      assert.equal(result.ok, true, `${role} may confirm ${tool}`);
      assert.equal(h.calls.mutations.length, mutationsBefore + 1);
    }
    assert.equal(h.calls.mutations.length, staffWrites.length);
  }
});

test("patient reads stay bound to the verified patient and booking needs explicit confirmation", async () => {
  const patientReads = [];
  const read = createAssistantReadToolExecutor({
    read: async (request, actor) => { patientReads.push({ request, actor }); return { patientId: actor.patientId, ownChart: [] }; },
    audit: async () => {},
  });
  const actor = { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 };
  assert.deepEqual(await read({ actor }, "staff.getPatientRecord", { patientId: 43 }), { ok: false, code: "forbidden" });
  assert.deepEqual(await read({ actor }, "patient.getDentalChart", { patientId: 43 }), { ok: false, code: "invalid_input" });
  assert.equal(patientReads.length, 0);
  const ownRecord = await read({ actor }, "patient.getDentalChart", {});
  assert.equal(ownRecord.ok, true);
  assert.equal(patientReads[0].actor.patientId, 42);

  const h = writeHarness();
  const input = { dentistId: 3, startAt: futureStart };
  const proposal = await h.tools.propose({ actor }, "patient.bookAppointment", input);
  assert.equal(proposal.ok, true);
  assert.equal(h.calls.mutations.length, 0);
  assert.equal(h.calls.proposed[0].input.patientId, 42);
  assert.equal((await h.tools.confirm({ actor }, proposal.confirmationId, "patient.bookAppointment", input)).ok, true);
  assert.equal(h.calls.mutations.length, 1);
});
