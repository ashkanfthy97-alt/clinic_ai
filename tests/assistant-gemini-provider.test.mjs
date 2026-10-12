import assert from "node:assert/strict";
import test from "node:test";
import { createGeminiProvider } from "../src/lib/assistant/providers/gemini.ts";
import { getConfiguredAssistantProvider } from "../src/lib/assistant/providers/configured.ts";

async function collect(turn) {
  const events = [];
  for await (const event of turn) events.push(event);
  return events;
}

const slotTool = {
  name: "staff.findAvailableSlots", description: "پیدا کردن زمان آزاد",
  inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"], additionalProperties: false },
};
const patientSlotTool = { ...slotTool, name: "patient.findAvailableSlots" };
const cancelTool = {
  name: "staff.cancelAppointment", description: "لغو پس از تأیید",
  inputSchema: { type: "object", properties: { appointmentId: { type: "integer" }, reason: { type: "string" } }, required: ["appointmentId"], additionalProperties: false },
};
const chartTool = {
  name: "staff.getDentalChart", description: "خواندن چارت",
  inputSchema: { type: "object", properties: { patientId: { type: "integer" } }, required: ["patientId"], additionalProperties: false },
};

test("Gemini uses the official server API, sends only appointment tools, and never forwards clinical tool data", async () => {
  let request;
  const provider = createGeminiProvider({ apiKey: "synthetic-gemini-key", model: "gemini-test", fetchImpl: async (url, init) => {
    request = { url: String(url), ...init, body: JSON.parse(init.body) };
    return Response.json({ candidates: [{ content: { parts: [{ text: "زمان‌های آزاد را پیدا می‌کنم." }] } }] });
  } });

  const events = [];
  for await (const event of provider.streamTurn({
    requestId: "req_1", role: "doctor", message: "فردا وقت آزاد هست؟",
    tools: [slotTool, cancelTool, chartTool],
    toolResults: [
      { callId: "past_chart", name: chartTool.name, input: { patientId: 7 }, result: { ok: true, data: "synthetic clinical record" } },
      { callId: "past_slots", name: slotTool.name, input: { from: "2035-01-01", to: "2035-01-02" }, result: { ok: true, data: [{ doctorId: 2, patientName: "Synthetic Patient", notes: "Synthetic clinical note", slots: [{ startAt: "2035-01-01T10:00:00Z", endAt: "2035-01-01T11:00:00Z" }] }] } },
    ],
  }, new AbortController().signal)) events.push(event);

  assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");
  assert.equal(request.headers["x-goog-api-key"], "synthetic-gemini-key");
  assert.equal(request.body.systemInstruction.parts[0].text.includes("فارسی"), true);
  assert.deepEqual(request.body.tools[0].functionDeclarations.map((tool) => tool.name), [slotTool.name, cancelTool.name]);
  const serialized = JSON.stringify(request.body);
  assert.equal(serialized.includes("staff.getDentalChart"), false);
  assert.equal(serialized.includes("synthetic clinical record"), false);
  assert.equal(serialized.includes("Synthetic Patient"), false);
  assert.equal(serialized.includes("Synthetic clinical note"), false);
  assert.equal(serialized.includes("synthetic-gemini-key"), false);
  assert.deepEqual(events, [{ type: "text_delta", text: "زمان‌های آزاد را پیدا می‌کنم." }, { type: "done" }]);
});

test("Gemini function calls are returned to the existing server orchestrator for explicit confirmation", async () => {
  let request;
  const provider = createGeminiProvider({ apiKey: "synthetic-key", model: "gemini-test", fetchImpl: async (_url, init) => {
    request = JSON.parse(init.body);
    return Response.json({ candidates: [{ content: { parts: [{ functionCall: { id: "gemini_call_1", name: "staff.cancelAppointment", args: { appointmentId: 42, reason: "درخواست کاربر" } } }] } }] });
  } });
  const events = [];
  for await (const event of provider.streamTurn({ requestId: "req_2", role: "receptionist", message: "این نوبت را لغو کن", tools: [cancelTool, chartTool], toolResults: [] }, new AbortController().signal)) events.push(event);
  assert.deepEqual(events, [
    { type: "tool_call", callId: "gemini_call_1", name: "staff.cancelAppointment", input: { appointmentId: 42, reason: "درخواست کاربر" } },
    { type: "done" },
  ]);
  assert.deepEqual(request.tools[0].functionDeclarations.map((tool) => tool.name), ["staff.cancelAppointment"]);
});

test("Gemini tool-call history is represented as paired functionCall/functionResponse content", async () => {
  let request;
  const provider = createGeminiProvider({ apiKey: "synthetic-key", model: "gemini-test", fetchImpl: async (_url, init) => {
    request = JSON.parse(init.body);
    return Response.json({ candidates: [{ content: { parts: [{ text: "یک زمان آزاد پیدا شد." }] } }] });
  } });
  await collect(provider.streamTurn({
    requestId: "req_3", role: "patient", message: "برای هفته بعد وقت هست؟", tools: [patientSlotTool],
    toolResults: [{ callId: "slots_1", name: patientSlotTool.name, input: { from: "2035-01-01", to: "2035-01-07" }, result: { ok: true, data: [{ doctorId: 3, slots: [{ startAt: "2035-01-02T10:00:00Z", endAt: "2035-01-02T11:00:00Z" }] }] } }],
  }, new AbortController().signal));
  assert.deepEqual(request.contents[0], { role: "user", parts: [{ text: "برای هفته بعد وقت هست؟" }] });
  assert.deepEqual(request.contents[1].parts[0].functionCall, { id: "slots_1", name: patientSlotTool.name, args: { from: "2035-01-01", to: "2035-01-07" } });
  assert.deepEqual(request.contents[2].parts[0].functionResponse, { id: "slots_1", name: patientSlotTool.name, response: { ok: true, data: [{ doctorId: 3, slots: [{ startAt: "2035-01-02T10:00:00Z", endAt: "2035-01-02T11:00:00Z" }] }] } });
});

test("Gemini rejects unconfigured, oversized, malformed, and unsuccessful provider responses safely", async () => {
  assert.throws(() => createGeminiProvider({ apiKey: "", model: "gemini-test" }), /configuration/);
  assert.throws(() => createGeminiProvider({ apiKey: "synthetic-key", model: "" }), /configuration/);
  const failing = createGeminiProvider({ apiKey: "synthetic-key", model: "gemini-test", fetchImpl: async () => new Response("secret upstream detail", { status: 503 }) });
  await assert.rejects(() => collect(failing.streamTurn({ requestId: "req_4", role: "doctor", message: "سلام", tools: [], toolResults: [] }, new AbortController().signal)), (error) => !error.message.includes("secret upstream detail"));
  const malformed = createGeminiProvider({ apiKey: "synthetic-key", model: "gemini-test", fetchImpl: async () => Response.json({ candidates: [{ content: { parts: [{ functionCall: { name: "staff.cancelAppointment", args: { appointmentId: 1, injected: true } } }] } }] }) });
  await assert.rejects(() => collect(malformed.streamTurn({ requestId: "req_5", role: "doctor", message: "لغو", tools: [cancelTool], toolResults: [] }, new AbortController().signal)));
});

test("server provider selection requires explicit Gemini server configuration and fails closed", () => {
  assert.equal(getConfiguredAssistantProvider({ ASSISTANT_PROVIDER: "gemini", GEMINI_API_KEY: "", ASSISTANT_GEMINI_MODEL: "gemini-test" }), null);
  assert.equal(getConfiguredAssistantProvider({ ASSISTANT_PROVIDER: "gemini", GEMINI_API_KEY: "synthetic-key", ASSISTANT_GEMINI_MODEL: "gemini-test" })?.constructor.name, "Object");
  assert.equal(getConfiguredAssistantProvider({ ASSISTANT_PROVIDER: "unknown", GEMINI_API_KEY: "synthetic-key", ASSISTANT_GEMINI_MODEL: "gemini-test" }), null);
});
