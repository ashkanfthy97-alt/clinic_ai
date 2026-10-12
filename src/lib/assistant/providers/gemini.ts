import "server-only";

import type { AssistantRole, AssistantToolName } from "@/lib/assistant/policy";
import type { AssistantTurnInput, ConversationProvider } from "@/lib/assistant/providers/contracts";

type ProviderConfig = { apiKey: string; model: string; fetchImpl?: typeof fetch; endpoint?: string };

const safeTools: Record<AssistantRole, ReadonlySet<string>> = {
  doctor: new Set(["staff.findAvailableSlots", "staff.createAppointment", "staff.updateAppointment", "staff.cancelAppointment"]),
  receptionist: new Set(["staff.findAvailableSlots", "staff.createAppointment", "staff.updateAppointment", "staff.cancelAppointment"]),
  patient: new Set(["patient.findAvailableSlots", "patient.bookAppointment"]),
  guest: new Set(["guest.proposeBooking"]),
};

const systemPrompt: Record<AssistantRole, string> = {
  doctor: "دستیار فارسی کلینیک هستی. فقط درباره زمان‌بندی و نوبت‌ها کمک کن. هیچ پرونده یا داده بالینی در اختیارت نیست؛ درخواست‌های بالینی را نپذیر. هر تغییر نوبت فقط پیشنهاد است و تا تأیید صریح پزشک اجرا نمی‌شود. پاسخ کوتاه و فارسی باشد.",
  receptionist: "دستیار فارسی پذیرش هستی. فقط درباره زمان‌بندی و نوبت‌ها کمک کن. هیچ پرونده یا داده بالینی در اختیارت نیست؛ درخواست بالینی را نپذیر. هر تغییر نوبت فقط پیشنهاد است و تا تأیید صریح منشی اجرا نمی‌شود. پاسخ کوتاه و فارسی باشد.",
  patient: "دستیار فارسی بیمار هستی. فقط برای یافتن زمان خالی و پیشنهاد نوبت کمک کن. هیچ پرونده یا داده بالینی در اختیارت نیست؛ درخواست بالینی را نپذیر. رزرو فقط پس از تأیید صریح بیمار انجام می‌شود. پاسخ کوتاه و فارسی باشد.",
  guest: "راهنمای فارسی رزرو عمومی هستی. فقط زمان‌های عمومی موجود را توضیح بده و گزینه‌ای برای بازبینی کاربر پیشنهاد کن. نوبت را ثبت‌شده اعلام نکن. اطلاعات خصوصی یا بالینی در اختیارت نیست. پاسخ کوتاه و فارسی باشد.",
};

function permittedTools(turn: AssistantTurnInput) {
  const names = safeTools[turn.role];
  return turn.tools.filter((tool) => names.has(tool.name));
}

function toGeminiSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toGeminiSchema);
  if (!value || typeof value !== "object") return value;
  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(source)) {
    if (key === "additionalProperties" || key === "anyOf") continue;
    if (key === "type" && typeof child === "string") result.type = child.toUpperCase();
    else result[key] = toGeminiSchema(child);
  }
  return result;
}

function validInput(tool: AssistantTurnInput["tools"][number], value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  const props = tool.inputSchema.properties;
  if (Object.keys(input).some((key) => !(key in props))) return false;
  if (tool.inputSchema.required.some((key) => !(key in input))) return false;
  return Object.entries(input).every(([key, item]) => {
    const schema = props[key] as { type?: string } | undefined;
    return Boolean(schema && (schema.type === "integer" ? Number.isSafeInteger(item) : schema.type === "number" ? typeof item === "number" && Number.isFinite(item) : schema.type === "array" ? Array.isArray(item) : schema.type === "object" ? Boolean(item && typeof item === "object" && !Array.isArray(item)) : schema.type === "boolean" ? typeof item === "boolean" : typeof item === "string"));
  });
}

function safeToolResult(name: AssistantToolName, value: unknown): unknown {
  if (!value || typeof value !== "object") return { ok: false, code: "unavailable" };
  const result = value as Record<string, unknown>;
  if (result.ok !== true) {
    const code = typeof result.code === "string" && /^[a-z_]{1,40}$/.test(result.code) ? result.code : "unavailable";
    return { ok: false, code };
  }
  if (name === "staff.findAvailableSlots" || name === "patient.findAvailableSlots") {
    if (!Array.isArray(result.data)) return { ok: false, code: "unavailable" };
    const data = result.data.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const row = entry as Record<string, unknown>;
      if (!Number.isSafeInteger(row.doctorId) || !Array.isArray(row.slots)) return [];
      const slots = row.slots.flatMap((slot) => {
        if (!slot || typeof slot !== "object") return [];
        const times = slot as Record<string, unknown>;
        if (typeof times.startAt !== "string" || typeof times.endAt !== "string") return [];
        return [{ startAt: times.startAt, endAt: times.endAt }];
      });
      return [{ doctorId: row.doctorId, slots }];
    });
    return { ok: true, data };
  }
  if (name === "guest.proposeBooking") return { ok: true, proposalOnly: true };
  return { ok: true, confirmationRequired: true };
}

async function readBoundedJson(response: Response, maximum: number): Promise<unknown> {
  if (Number(response.headers.get("content-length") ?? 0) > maximum) throw new Error("Assistant provider response invalid");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Assistant provider response invalid");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    size += item.value.byteLength;
    if (size > maximum) { await reader.cancel(); throw new Error("Assistant provider response invalid"); }
    chunks.push(item.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error("Assistant provider response invalid"); }
}

export function createGeminiProvider(config: ProviderConfig): ConversationProvider {
  if (!config.apiKey?.trim() || !config.model?.trim() || !/^[A-Za-z0-9._-]{1,80}$/.test(config.model)) throw new Error("Assistant provider configuration is required");
  const fetchImpl = config.fetchImpl ?? fetch;
  const endpoint = config.endpoint ?? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
  return {
    async *streamTurn(turn, signal) {
      const tools = permittedTools(turn);
      const toolByName = new Map<string, (typeof tools)[number]>(tools.map((tool) => [tool.name, tool]));
      const contents: Array<Record<string, unknown>> = [{ role: "user", parts: [{ text: turn.message }] }];
      for (const entry of turn.toolResults) {
        const tool = toolByName.get(entry.name);
        if (!tool || !/^[A-Za-z0-9_-]{1,80}$/.test(entry.callId) || !validInput(tool, entry.input ?? {})) continue;
        // Appointment availability and confirmation summaries are the only backend results allowed upstream.
        const safeResult = safeToolResult(tool.name, entry.result);
        const result = JSON.stringify(safeResult);
        if (result.length > 8_000) continue;
        contents.push({ role: "model", parts: [{ functionCall: { id: entry.callId, name: entry.name, args: entry.input ?? {} } }] });
        contents.push({ role: "user", parts: [{ functionResponse: { id: entry.callId, name: entry.name, response: safeResult } }] });
      }
      const body: Record<string, unknown> = {
        systemInstruction: { parts: [{ text: systemPrompt[turn.role] }] },
        contents,
        generationConfig: { maxOutputTokens: 1_200, temperature: 0.2 },
      };
      if (tools.length) body.tools = [{ functionDeclarations: tools.map((tool) => ({ name: tool.name, description: tool.description, parameters: toGeminiSchema(tool.inputSchema) })) }];
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
          body: JSON.stringify(body), signal, cache: "no-store",
        });
      } catch { throw new Error("Assistant provider request failed"); }
      if (!response.ok) throw new Error("Assistant provider request failed");
      const payload = await readBoundedJson(response, 128_000);
      if (!payload || typeof payload !== "object" || !Array.isArray((payload as { candidates?: unknown }).candidates)) throw new Error("Assistant provider response invalid");
      const candidate = (payload as { candidates: Array<{ content?: { parts?: unknown[] }; finishReason?: string }> }).candidates[0];
      if (!candidate || !Array.isArray(candidate.content?.parts) || candidate.finishReason === "SAFETY") throw new Error("Assistant provider response invalid");
      let calls = 0;
      for (const part of candidate.content.parts) {
        if (!part || typeof part !== "object") continue;
        const item = part as Record<string, unknown>;
        if (typeof item.text === "string" && item.text) yield { type: "text_delta", text: item.text };
        if (item.functionCall && typeof item.functionCall === "object") {
          const call = item.functionCall as Record<string, unknown>;
          const tool = typeof call.name === "string" ? toolByName.get(call.name) : undefined;
          const id = typeof call.id === "string" ? call.id : `gemini_call_${++calls}`;
          if (!tool || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || !validInput(tool, call.args)) throw new Error("Assistant provider output invalid");
          yield { type: "tool_call", callId: id, name: tool.name, input: call.args };
        }
      }
      yield { type: "done" };
    },
  };
}
