import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantOrchestrator } from "../src/lib/assistant/orchestrator.ts";

function fakeProvider(eventsOrFactory) {
  const inputs = [];
  return {
    inputs,
    provider: {
      async *streamTurn(input) {
        inputs.push(input);
        const events = typeof eventsOrFactory === "function" ? eventsOrFactory(input) : eventsOrFactory;
        for (const event of events) yield event;
      },
    },
  };
}

test("only current-role tools and minimal current-turn context reach the provider", async () => {
  const fake = fakeProvider([{ type: "text_delta", text: "در حال بررسی" }, { type: "done" }]);
  const orchestrator = createAssistantOrchestrator(fake.provider);
  const events = [];
  for await (const event of orchestrator({
    context: { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } },
    message: "برنامهٔ امروز چیست؟",
    requestId: "req-1",
  })) events.push(event);
  assert.equal(fake.inputs.length, 1);
  assert.equal(fake.inputs[0].role, "doctor");
  assert.equal(fake.inputs[0].tools.some((tool) => tool.name.startsWith("patient.")), false);
  assert.equal(JSON.stringify(fake.inputs[0]).includes("userId"), false);
  assert.equal(JSON.stringify(fake.inputs[0]).includes("SESSION_SECRET"), false);
  assert.deepEqual(events.map((event) => event.type), ["text_delta", "done"]);
});

test("patient tool requests are checked against patient permissions and bounded inputs", async () => {
  const fake = fakeProvider((input) => input.toolResults.length
    ? [{ type: "text_delta", text: "این فقط اطلاعات پروندهٔ شماست." }, { type: "done" }]
    : [{ type: "tool_call", callId: "call-1", name: "patient.getDentalChart", input: {} }, { type: "done" }]);
  const reads = [];
  const orchestrator = createAssistantOrchestrator(fake.provider, {
    executeRead: async (_context, name, input) => { reads.push({ name, input }); return { ok: true, data: { teeth: [{ fdiNumber: 11 }] } }; },
  });
  const events = [];
  for await (const event of orchestrator({ context: { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } }, message: "چارت من را توضیح بده", requestId: "req-2" })) events.push(event);
  assert.deepEqual(reads, [{ name: "patient.getDentalChart", input: {} }]);
  assert.equal(fake.inputs[1].toolResults[0].result.data.teeth[0].fdiNumber, 11);
  assert.equal(JSON.stringify(fake.inputs[0]).includes("patientAccountId"), false);
  assert.deepEqual(events.map((event) => event.type), ["tool_result", "text_delta", "done"]);
});

test("model-generated write calls create a proposal but never perform a mutation", async () => {
  const fake = fakeProvider((input) => input.toolResults.length
    ? [{ type: "text_delta", text: "تغییر برای تأیید شما آماده است." }, { type: "done" }]
    : [{ type: "tool_call", callId: "call-2", name: "staff.updatePatientNote", input: { patientId: 42, notes: "پیگیری" } }, { type: "done" }]);
  const writes = [];
  const orchestrator = createAssistantOrchestrator(fake.provider, {
    proposeWrite: async (_context, name, input) => { writes.push({ name, input }); return { ok: true, confirmationId: "secret-confirm-id", expiresAt: new Date("2026-10-05T12:00:00.000Z"), preview: { summary: "ویرایش یادداشت", before: "قدیمی", after: "جدید" } }; },
  });
  const events = [];
  for await (const event of orchestrator({ context: { actor: { kind: "staff", userId: 3, clinicId: 5, role: "receptionist" } }, message: "یادداشت را ثبت کن", requestId: "req-3" })) events.push(event);
  assert.equal(writes.length, 1);
  assert.equal(events.find((event) => event.type === "write_proposal").confirmationId, "secret-confirm-id");
  assert.equal(fake.inputs[1].toolResults[0].result.confirmationId, undefined);
});

test("unapproved patient tools and provider failures return safe errors", async () => {
  const fake = fakeProvider([{ type: "tool_call", callId: "call-3", name: "staff.getPatientRecord", input: { patientId: 2 } }, { type: "done" }]);
  const orchestrator = createAssistantOrchestrator(fake.provider);
  const events = [];
  for await (const event of orchestrator({ context: { actor: { kind: "patient", patientId: 42, patientAccountId: 7, clinicId: 5 } }, message: "اطلاعات بیمار دیگر", requestId: "req-4" })) events.push(event);
  assert.equal(events.some((event) => event.type === "error" && event.code === "forbidden"), true);

  const broken = createAssistantOrchestrator({ async *streamTurn() { throw new Error("private vendor failure"); } });
  const failures = [];
  for await (const event of broken({ context: { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } }, message: "سلام", requestId: "req-5" })) failures.push(event);
  assert.equal(failures.at(-1).code, "provider_error");
  assert.equal(JSON.stringify(failures).includes("private vendor failure"), false);
});

test("provider timeout and request bounds fail safely", async () => {
  const stalled = createAssistantOrchestrator({ async *streamTurn() { await new Promise(() => {}); } }, {}, { timeoutMs: 20 });
  const events = [];
  for await (const event of stalled({ context: { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } }, message: "سلام", requestId: "req-6" })) events.push(event);
  assert.equal(events.some((event) => event.type === "error" && event.code === "timeout"), true);

  const fake = fakeProvider([{ type: "done" }]);
  const orchestrator = createAssistantOrchestrator(fake.provider, {}, { maxMessageChars: 8 });
  const invalid = [];
  for await (const event of orchestrator({ context: { actor: { kind: "staff", userId: 3, clinicId: 5, role: "doctor" } }, message: "پیامی بیشتر از حد", requestId: "req-7" })) invalid.push(event);
  assert.equal(invalid[0].code, "invalid_input");
  assert.equal(fake.inputs.length, 0);
});
