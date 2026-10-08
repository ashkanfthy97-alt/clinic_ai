import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantWriteTools } from "../src/lib/assistant/tools/writes.ts";

function harness(options = {}) {
  const calls = { preview: [], mutate: [], audit: [] };
  const confirmations = new Map();
  let id = 0;
  return {
    calls,
    tools: createAssistantWriteTools({
      preview: async (actor, tool, input) => {
        calls.preview.push({ actor, tool, input });
        return { before: tool.startsWith("patient.") ? null : { version: 1 }, after: input, summary: "پیش‌نمایش تغییر" };
      },
      createConfirmation: async (actor, role, tool, payload) => {
        const confirmationId = `confirmation-${++id}`;
        confirmations.set(confirmationId, { actor, role, tool, payload, consumed: false });
        return { confirmationId, expiresAt: new Date(Date.now() + 300000) };
      },
      executeConfirmed: async ({ actor, confirmationId, role, tool }, prepare) => {
        const prepared = await prepare();
        if (!prepared) return null;
        const payload = prepared.payload;
        const stored = confirmations.get(confirmationId);
        if (!stored || stored.consumed || stored.actor !== actor || stored.role !== role || stored.tool !== tool || JSON.stringify(stored.payload) !== JSON.stringify(payload)) return null;
        stored.consumed = true;
        return prepared.mutate();
      },
      mutate: async (actor, tool, payload) => {
        calls.mutate.push({ actor, tool, payload });
        return { updated: true };
      },
      audit: options.audit ?? (async (event) => calls.audit.push(event)),
    }, { now: () => new Date("2035-01-01T00:00:00.000Z") }),
  };
}

const staffInputs = {
  "staff.updatePatientProfile": { patientId: 42, firstName: "مریم" },
  "staff.updateMedicalHistory": { patientId: 42, allergies: "پنی‌سیلین" },
  "staff.updatePatientNote": { patientId: 42, notes: "پیگیری" },
  "staff.updateDentalChart": { patientId: 42, fdiNumber: 11, status: "healthy", note: "" },
  "staff.createTreatment": { patientId: 42, dentistId: 3, procedure: "ترمیم", toothRef: 11 },
  "staff.updateTreatment": { treatmentId: 8, procedure: "ترمیم" },
  "staff.completeTreatment": { patientId: 42, dentistId: 3, procedure: "ترمیم", toothRef: 11 },
  "staff.createAppointment": { patientId: 42, dentistId: 3, startAt: "2035-01-10T08:00:00.000Z", reason: "معاینه" },
  "staff.updateAppointment": { appointmentId: 9, reason: "پیگیری" },
  "staff.cancelAppointment": { appointmentId: 9, reason: "لغو" },
  "staff.updateDoctorAvailability": { doctorId: 3, workingDays: [], weeklyAbsences: [] },
};

test("both staff roles can propose every approved staff write, without mutating", async () => {
  for (const role of ["doctor", "receptionist"]) {
    const h = harness();
    const actor = { kind: "staff", userId: 3, clinicId: 5, role };
    for (const [tool, input] of Object.entries(staffInputs)) {
      const proposal = await h.tools.propose({ actor }, tool, input);
      assert.equal(proposal.ok, true, `${role} may propose ${tool}`);
    }
    assert.equal(h.calls.mutate.length, 0);
    assert.equal(h.calls.preview.length, Object.keys(staffInputs).length);
  }
});

test("invalid chart, appointment, and availability inputs are rejected before preview", async () => {
  const h = harness();
  const context = { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } };
  for (const [tool, input] of [
    ["staff.updateDentalChart", { patientId: 42, fdiNumber: 99, status: "healthy", note: "" }],
    ["staff.updateDentalChart", { patientId: 42, fdiNumber: 11, status: "unverified", note: "" }],
    ["staff.createAppointment", { patientId: 42, dentistId: 3, startAt: "yesterday", reason: "معاینه" }],
    ["staff.updateDoctorAvailability", { doctorId: 3, workingDays: [{ dayOfWeek: 9, startTime: "aa", endTime: "bb" }] }],
    ["staff.updateDoctorAvailability", { doctorId: 3, workingDays: [{ dayOfWeek: 2, startTime: "10:00", endTime: "12:00" }], weeklyAbsences: [{ dayOfWeek: 2, startTime: "12:00", endTime: "13:00" }] }],
  ]) {
    assert.deepEqual(await h.tools.propose(context, tool, input), { ok: false, code: "invalid_input" });
  }
  assert.equal(h.calls.preview.length, 0);
});

test("patients cannot propose staff writes and only their own booking can be proposed", async () => {
  const h = harness();
  const context = { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } };
  assert.deepEqual(await h.tools.propose(context, "staff.updateDentalChart", staffInputs["staff.updateDentalChart"]), { ok: false, code: "forbidden" });
  const booking = await h.tools.propose(context, "patient.bookAppointment", { dentistId: 3, startAt: "2035-01-10T08:00:00.000Z" });
  assert.equal(booking.ok, true);
  assert.equal(h.calls.preview[0].input.patientId, 42);
});

test("a matching confirmation executes once; altered and replayed writes do not mutate", async () => {
  const h = harness();
  const context = { actor: { kind: "staff", userId: 3, clinicId: 5, role: "receptionist" } };
  const input = staffInputs["staff.updatePatientNote"];
  const proposal = await h.tools.propose(context, "staff.updatePatientNote", input);
  assert.equal(h.calls.mutate.length, 0);
  assert.deepEqual(await h.tools.confirm(context, proposal.confirmationId, "staff.updatePatientNote", { ...input, notes: "تغییر دیگر" }), { ok: false, code: "forbidden" });
  assert.deepEqual(await h.tools.confirm(context, proposal.confirmationId, "staff.updatePatientNote", input), { ok: true, data: { updated: true } });
  assert.deepEqual(await h.tools.confirm(context, proposal.confirmationId, "staff.updatePatientNote", input), { ok: false, code: "forbidden" });
  assert.equal(h.calls.mutate.length, 1);
  assert.equal(JSON.stringify(h.calls.audit).includes("پیگیری"), false);
});

test("patient booking binds the authenticated patient and a one-time confirmation", async () => {
  const h = harness();
  const context = { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } };
  const input = { dentistId: 3, startAt: "2035-01-10T08:00:00.000Z" };
  const proposal = await h.tools.propose(context, "patient.bookAppointment", input);
  assert.equal(proposal.ok, true);
  assert.equal(h.calls.preview[0].input.patientId, 42);
  assert.deepEqual(await h.tools.confirm(context, proposal.confirmationId, "patient.bookAppointment", input), { ok: true, data: { updated: true } });
  assert.deepEqual(await h.tools.confirm(context, proposal.confirmationId, "patient.bookAppointment", input), { ok: false, code: "forbidden" });
  assert.equal(h.calls.mutate.length, 1);
});

test("a post-commit audit failure cannot report an already committed write as failed", async () => {
  const h = harness({ audit: async (event) => { if (event.outcome === "confirmed") throw new Error("audit unavailable"); } });
  const context = { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } };
  const input = staffInputs["staff.updatePatientNote"];
  const proposal = await h.tools.propose(context, "staff.updatePatientNote", input);
  const result = await h.tools.confirm(context, proposal.confirmationId, "staff.updatePatientNote", input);
  assert.deepEqual(result, { ok: true, data: { updated: true } });
  assert.equal(h.calls.mutate.length, 1);
});

test("schema-minimal optional note and reason are accepted; invalid values are not", async () => {
  const h = harness();
  const context = { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } };
  assert.equal((await h.tools.propose(context, "staff.updateDentalChart", { patientId: 42, fdiNumber: 11, status: "filled" })).ok, true);
  assert.equal((await h.tools.propose(context, "staff.createAppointment", { patientId: 42, dentistId: 3, startAt: "2035-01-10T08:00:00.000Z" })).ok, true);
  assert.deepEqual(await h.tools.propose(context, "staff.updateDentalChart", { patientId: 42, fdiNumber: 11, status: "filled", note: 7 }), { ok: false, code: "invalid_input" });
});

test("future appointment validation uses the injected clock, not calendar time", async () => {
  const h = harness();
  const context = { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } };
  assert.deepEqual(await h.tools.propose(context, "patient.bookAppointment", { dentistId: 3, startAt: "2034-12-31T08:00:00.000Z" }), { ok: false, code: "invalid_input" });
  assert.equal((await h.tools.propose(context, "patient.bookAppointment", { dentistId: 3, startAt: "2035-01-10T08:00:00.000Z" })).ok, true);
});
