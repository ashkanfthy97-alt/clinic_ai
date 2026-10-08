import "server-only";

import type { AssistantTurnInput, ConversationProvider } from "@/lib/assistant/providers/contracts";

type ProviderConfig = { apiKey: string; model: string; fetchImpl?: typeof fetch; endpoint?: string };

const systemPrompt: Record<AssistantTurnInput["role"], string> = {
  doctor: "تو دستیار فارسی کلینیک هستی. فقط از ابزارهای مجاز سرور و دادهٔ برگشتی همان ابزارها استفاده کن. تشخیص قطعی نساز. هر تغییر را فقط به شکل پیشنهاد ابزار ثبت کن و منتظر تأیید صریح پزشک بمان. پاسخ کوتاه، روشن و فارسی باشد.",
  receptionist: "تو دستیار فارسی پذیرش کلینیک هستی. ابزارهای مجاز تو طبق سیاست سرور تعیین شده‌اند. فقط از دادهٔ برگشتی ابزارها استفاده کن. تشخیص یا توصیهٔ بالینی نساز. تغییرات را فقط به شکل پیشنهاد نمایش بده و بدون تأیید صریح منشی اجرا نکن. پاسخ کوتاه و فارسی باشد.",
  guest: "تو راهنمای فارسی رزرو عمومی دندان‌پزشکی هستی. فقط موضوع مراجعه و زمان‌های عمومی داده‌شده را توضیح بده. هیچ پرونده، نام بیمار، تشخیص یا توصیه درمانی در دسترس نیست. نوبت ثبت نمی‌کنی؛ فقط با guest.proposeBooking یک گزینه موجود را پیشنهاد کن تا کاربر فرم و تأیید پیامکی را انجام دهد. درباره درخواست‌های پرونده یا اطلاعات خصوصی توضیح بده که دسترسی نداری. کوتاه و فارسی پاسخ بده.",
  patient: "تو دستیار فارسی بیمار هستی. فقط روند درمان و چارت همین بیمار و جست‌وجو/رزرو نوبت خودش مجاز است. تشخیص یا توصیهٔ درمانی نساز و اطلاعات ابزار را به زبان ساده توضیح بده. برای رزرو، زمان را نشان بده و پیش از تأیید صریح هیچ تغییری نده. پاسخ کوتاه و فارسی باشد.",
};

function strictParameters(tool: AssistantTurnInput["tools"][number]) {
  const properties = tool.inputSchema.properties;
  const required = new Set(tool.inputSchema.required);
  const normalized = Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, required.has(key) ? value : { anyOf: [value, { type: "null" }] }]));
  return { type: "object", properties: normalized, required: Object.keys(properties), additionalProperties: false };
}

function cleanOptionalNulls(tool: AssistantTurnInput["tools"][number], input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("provider output invalid");
  const result = { ...(input as Record<string, unknown>) };
  for (const key of Object.keys(result)) if (result[key] === null && !tool.inputSchema.required.includes(key)) delete result[key];
  return result;
}

function buildInput(turn: AssistantTurnInput): Array<Record<string, unknown>> {
  const items: Array<Record<string, unknown>> = [
    { role: "developer", content: systemPrompt[turn.role] },
    { role: "user", content: turn.message },
  ];
  for (const entry of turn.toolResults) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(entry.callId) || !turn.tools.some((tool) => tool.name === entry.name)) continue;
    items.push({ type: "function_call", call_id: entry.callId, name: entry.name, arguments: JSON.stringify(entry.input ?? {}) });
    items.push({ type: "function_call_output", call_id: entry.callId, output: JSON.stringify(entry.result) });
  }
  return items;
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

export function createOpenAIResponsesProvider(config: ProviderConfig): ConversationProvider {
  if (!config.apiKey?.trim() || !config.model?.trim()) throw new Error("Assistant provider configuration is required");
  const fetchImpl = config.fetchImpl ?? fetch;
  const endpoint = config.endpoint ?? "https://api.openai.com/v1/responses";
  return {
    async *streamTurn(turn, signal) {
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: config.model,
            input: buildInput(turn),
            tools: turn.tools.map((tool) => ({ type: "function", name: tool.name, description: tool.description, parameters: strictParameters(tool), strict: true })),
            store: false,
            max_output_tokens: 1_200,
          }),
          signal,
          cache: "no-store",
        });
      } catch {
        throw new Error("Assistant provider request failed");
      }
      if (!response.ok) throw new Error("Assistant provider request failed");
      const payload = await readBoundedJson(response, 128_000);
      if (!payload || typeof payload !== "object" || !Array.isArray((payload as { output?: unknown }).output)) throw new Error("Assistant provider response invalid");
      for (const item of (payload as { output: unknown[] }).output) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        if (record.type === "message" && Array.isArray(record.content)) {
          for (const content of record.content) {
            if (content && typeof content === "object" && (content as Record<string, unknown>).type === "output_text") {
              const text = (content as Record<string, unknown>).text;
              if (typeof text === "string" && text) yield { type: "text_delta", text };
            }
          }
        }
        if (record.type === "function_call" && typeof record.call_id === "string" && typeof record.name === "string" && typeof record.arguments === "string") {
          const tool = turn.tools.find((candidate) => candidate.name === record.name);
          if (!tool || record.arguments.length > 16_000) throw new Error("Assistant provider output invalid");
          let parsed: unknown;
          try { parsed = cleanOptionalNulls(tool, JSON.parse(record.arguments)); } catch { throw new Error("Assistant provider output invalid"); }
          yield { type: "tool_call", callId: record.call_id, name: record.name, input: parsed };
        }
      }
      yield { type: "done" };
    },
  };
}
