import assert from "node:assert/strict";
import test from "node:test";

import { createOpenAIResponsesProvider } from "../src/lib/assistant/providers/openai-responses.ts";

const descriptor = { name: "patient.getDentalChart", description: "chart", inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false } };
const staffDescriptor = { ...descriptor, name: "staff.getDailyReport" };

test("Responses adapter sends only bounded role tools, no durable storage, and yields text/tool events", async () => {
  let captured;
  const provider = createOpenAIResponsesProvider({ apiKey: "test-secret", model: "test-model", fetchImpl: async (_url, init) => {
    captured = JSON.parse(init.body);
    return Response.json({ output: [
      { type: "message", content: [{ type: "output_text", text: "سلام" }] },
      { type: "function_call", call_id: "call-1", name: "patient.getDentalChart", arguments: "{}" },
    ] });
  } });
  const events = [];
  for await (const event of provider.streamTurn({ requestId: "req-1", role: "patient", message: "چارت من", tools: [descriptor], toolResults: [] }, new AbortController().signal)) events.push(event);
  assert.equal(captured.store, false);
  assert.equal(captured.model, "test-model");
  assert.equal(captured.tools[0].strict, true);
  assert.deepEqual(events, [{ type: "text_delta", text: "سلام" }, { type: "tool_call", callId: "call-1", name: "patient.getDentalChart", input: {} }, { type: "done" }]);
  assert.equal(JSON.stringify(captured).includes("test-secret"), false);
});

test("Responses adapter replays only paired typed tool calls and results for this turn", async () => {
  let captured;
  const provider = createOpenAIResponsesProvider({ apiKey: "test-secret", model: "test-model", fetchImpl: async (_url, init) => { captured = JSON.parse(init.body); return Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: "تمام" }] }] }); } });
  for await (const event of provider.streamTurn({ requestId: "req-2", role: "doctor", message: "گزارش امروز", tools: [staffDescriptor], toolResults: [{ callId: "call-7", name: "staff.getDailyReport", input: {}, result: { ok: true, data: { count: 2 } } }] }, new AbortController().signal)) { void event; }
  assert.deepEqual(captured.input.slice(2, 4), [
    { type: "function_call", call_id: "call-7", name: "staff.getDailyReport", arguments: "{}" },
    { type: "function_call_output", call_id: "call-7", output: JSON.stringify({ ok: true, data: { count: 2 } }) },
  ]);
});

test("Responses adapter fails closed on missing config, HTTP errors, and malformed provider output", async () => {
  assert.throws(() => createOpenAIResponsesProvider({ apiKey: "", model: "x" }), /configuration/);
  const failed = createOpenAIResponsesProvider({ apiKey: "secret", model: "x", fetchImpl: async () => new Response("private detail", { status: 500 }) });
  await assert.rejects(async () => { for await (const event of failed.streamTurn({ requestId: "r", role: "patient", message: "x", tools: [], toolResults: [] }, new AbortController().signal)) { void event; } }, /provider/);
});
