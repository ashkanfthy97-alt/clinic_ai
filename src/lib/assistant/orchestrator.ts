import { getAssistantToolsForRole, isAssistantToolAllowed, type AssistantActor, type AssistantRole, type AssistantToolName, type AssistantWriteToolName } from "@/lib/assistant/policy";
import { executeAssistantReadTool } from "@/lib/assistant/tools/reads";
import { proposeAssistantWrite } from "@/lib/assistant/tools/writes";
import { toothStatusValues } from "@/lib/status";
import type { AssistantToolContext, AssistantToolResult } from "@/lib/assistant/tools/types";
import type { AssistantProviderEvent, AssistantToolDescriptor, AssistantTurnEvent, AssistantTurnInput, ConversationProvider } from "@/lib/assistant/providers/contracts";

type ToolCall = Extract<AssistantProviderEvent, { type: "tool_call" }>;
type OrchestratorInput = { context: AssistantToolContext; message: string; requestId: string };
type OrchestratorDependencies = {
  executeRead: (context: AssistantToolContext, name: AssistantToolName, input: unknown) => Promise<AssistantToolResult<unknown>>;
  proposeWrite: (context: AssistantToolContext, name: AssistantToolName, input: unknown) => Promise<unknown>;
};
type OrchestratorOptions = { timeoutMs?: number; maxMessageChars?: number; maxOutputChars?: number; maxRounds?: number; maxToolCalls?: number; maxToolBytes?: number };

const readTools = new Set<AssistantToolName>([
  "staff.getDailyReport", "staff.searchPatients", "staff.getPatientRecord", "staff.getDentalChart", "staff.getTreatmentProgress", "staff.getSchedule", "staff.findAvailableSlots",
  "patient.getTreatmentProgress", "patient.getDentalChart", "patient.findAvailableSlots",
]);
const writeTools = new Set<AssistantToolName>([
  "staff.updatePatientProfile", "staff.updateMedicalHistory", "staff.updatePatientNote", "staff.updateDentalChart", "staff.createTreatment", "staff.updateTreatment", "staff.completeTreatment", "staff.createAppointment", "staff.updateAppointment", "staff.cancelAppointment", "staff.updateDoctorAvailability", "patient.bookAppointment",
]);

const fieldLists: Record<AssistantToolName, string[]> = {
  "guest.proposeBooking": ["slotIndex", "serviceId"],
  "staff.getDailyReport": [], "staff.searchPatients": ["query", "limit"], "staff.getPatientRecord": ["patientId"], "staff.getDentalChart": ["patientId"], "staff.getTreatmentProgress": ["patientId"], "staff.getSchedule": ["doctorId"], "staff.findAvailableSlots": ["from", "to", "doctorId"],
  "staff.updatePatientProfile": ["patientId", "firstName", "lastName", "phone", "email", "address", "dateOfBirth", "gender", "emergencyContactName", "emergencyContactPhone"], "staff.updateMedicalHistory": ["patientId", "allergies", "conditions", "medications", "alerts"], "staff.updatePatientNote": ["patientId", "notes"], "staff.updateDentalChart": ["patientId", "fdiNumber", "status", "note"], "staff.createTreatment": ["patientId", "dentistId", "procedure", "toothRef", "notes"], "staff.updateTreatment": ["treatmentId", "procedure", "toothRef", "notes"], "staff.completeTreatment": ["patientId", "dentistId", "procedure", "toothRef", "notes"], "staff.createAppointment": ["patientId", "dentistId", "startAt", "reason"], "staff.updateAppointment": ["appointmentId", "startAt", "reason"], "staff.cancelAppointment": ["appointmentId", "reason"], "staff.updateDoctorAvailability": ["doctorId", "workingDays", "weeklyAbsences", "timeOff"],
  "patient.getTreatmentProgress": [], "patient.getDentalChart": [], "patient.findAvailableSlots": ["from", "to", "doctorId"], "patient.bookAppointment": ["dentistId", "startAt"],
};
const requiredFields: Partial<Record<AssistantToolName, string[]>> = {
  "staff.searchPatients": ["query"], "staff.getPatientRecord": ["patientId"], "staff.getDentalChart": ["patientId"], "staff.getTreatmentProgress": ["patientId"],
  "staff.updatePatientProfile": ["patientId"], "staff.updateMedicalHistory": ["patientId"], "staff.updatePatientNote": ["patientId", "notes"], "staff.updateDentalChart": ["patientId", "fdiNumber", "status"],
  "staff.createTreatment": ["patientId", "dentistId", "procedure"], "staff.updateTreatment": ["treatmentId"], "staff.completeTreatment": ["patientId", "dentistId", "procedure"], "staff.createAppointment": ["patientId", "dentistId", "startAt"], "staff.updateAppointment": ["appointmentId"], "staff.cancelAppointment": ["appointmentId"], "staff.updateDoctorAvailability": ["doctorId", "workingDays", "weeklyAbsences"], "staff.findAvailableSlots": ["from", "to"], "patient.findAvailableSlots": ["from", "to"], "patient.bookAppointment": ["dentistId", "startAt"],
};
const descriptions: Record<AssistantToolName, string> = Object.fromEntries(getAssistantToolsForRole("doctor").map((name) => [name, `ابزار مجاز کلینیک: ${name}`]).concat(getAssistantToolsForRole("patient").map((name) => [name, `خدمت مجاز بیمار: ${name}`]))) as Record<AssistantToolName, string>;

function propertySchema(key: string): Record<string, unknown> {
  if (key === "dayOfWeek") return { type: "integer", minimum: 0, maximum: 6 };
  if (key === "status") return { type: "string", enum: toothStatusValues };
  if (key === "gender") return { type: "string", enum: ["female", "male", "other", ""] };
  if (["patientId", "dentistId", "doctorId", "appointmentId", "treatmentId", "fdiNumber", "limit", "dayOfWeek"].includes(key)) return { type: "integer", minimum: 1 };
  if (key === "workingDays" || key === "weeklyAbsences") return {
    type: "array", maxItems: 7,
    items: { type: "object", properties: { dayOfWeek: { type: "integer", minimum: 0, maximum: 6 }, startTime: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }, endTime: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" } }, required: ["dayOfWeek", "startTime", "endTime"], additionalProperties: false },
  };
  if (key === "timeOff") return {
    type: "array", maxItems: 100,
    items: { type: "object", properties: { startsAt: { type: "string" }, endsAt: { type: "string" } }, required: ["startsAt", "endsAt"], additionalProperties: false },
  };
  return { type: "string", maxLength: key === "notes" || key === "address" ? 5000 : 255 };
}

export function getAssistantToolDescriptors(role: AssistantRole): readonly AssistantToolDescriptor[] {
  return getAssistantToolsForRole(role).map((name) => ({
    name,
    description: descriptions[name],
    inputSchema: {
      type: "object",
      properties: Object.fromEntries(fieldLists[name].map((field) => [field, propertySchema(field)])),
      required: requiredFields[name] ?? [],
      additionalProperties: false,
    },
  }));
}

function allowedActor(context: AssistantToolContext): boolean {
  const actor = context?.actor as AssistantActor | undefined;
  return Boolean(actor && (actor.kind === "staff"
    ? Number.isSafeInteger(actor.userId) && actor.userId > 0 && (actor.role === "doctor" || actor.role === "receptionist")
    : actor.kind === "patient" && Number.isSafeInteger(actor.patientId) && actor.patientId > 0 && Number.isSafeInteger(actor.patientAccountId) && actor.patientAccountId > 0));
}
function jsonSize(value: unknown): number {
  try { return Buffer.byteLength(JSON.stringify(value), "utf8"); } catch { return Infinity; }
}
function resultForModel(value: unknown): unknown {
  if (value && typeof value === "object" && "ok" in value && value.ok === false) return value;
  if (value && typeof value === "object" && "ok" in value && value.ok === true && "confirmationId" in value) {
    const proposal = value as { preview?: { summary?: string } };
    return { ok: true, confirmationRequired: true, summary: proposal.preview?.summary ?? "تأیید انسانی لازم است" };
  }
  return value;
}

export function createAssistantOrchestrator(provider: ConversationProvider, dependencies: Partial<OrchestratorDependencies> = {}, options: OrchestratorOptions = {}) {
  const executeRead = dependencies.executeRead ?? executeAssistantReadTool;
  const proposeWrite = dependencies.proposeWrite ?? proposeAssistantWrite;
  const timeoutMs = options.timeoutMs ?? 25_000;
  const maxMessageChars = options.maxMessageChars ?? 4_000;
  const maxOutputChars = options.maxOutputChars ?? 12_000;
  const maxRounds = options.maxRounds ?? 3;
  const maxToolCalls = options.maxToolCalls ?? 5;
  const maxToolBytes = options.maxToolBytes ?? 16_000;

  return async function* orchestrate(request: OrchestratorInput): AsyncGenerator<AssistantTurnEvent> {
    const requestId = typeof request?.requestId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(request.requestId) ? request.requestId : "request";
    if (!allowedActor(request?.context) || typeof request.message !== "string" || request.message.trim().length < 1 || request.message.length > maxMessageChars || !/^[A-Za-z0-9_-]{1,64}$/.test(request.requestId)) {
      yield { type: "error", requestId, code: "invalid_input" }; return;
    }
    const actor = request.context.actor;
    const role: AssistantRole = actor.kind === "patient" ? "patient" : actor.role;
    const tools = getAssistantToolDescriptors(role);
    if (!tools.length) { yield { type: "error", requestId, code: "forbidden" }; return; }
    const deadline = Date.now() + timeoutMs;
    const toolResults: Array<AssistantTurnInput["toolResults"][number]> = [];
    const seenCalls = new Set<string>();
    let calls = 0;
    let proposals = 0;
    let outputChars = 0;
    for (let round = 0; round < maxRounds; round += 1) {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) { yield { type: "error", requestId, code: "timeout" }; return; }
      const input: AssistantTurnInput = { requestId, role, message: request.message.trim(), tools, toolResults: [...toolResults] };
      let iterator: AsyncIterator<AssistantProviderEvent>;
      try {
        iterator = provider.streamTurn(input, AbortSignal.timeout(remainingMs))[Symbol.asyncIterator]();
      } catch {
        yield { type: "error", requestId, code: "provider_error" }; return;
      }
      let sawToolCall = false;
      let sawDone = false;
      let totalProviderChars = 0;
      try {
        while (true) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const nextRemainingMs = deadline - Date.now();
          if (nextRemainingMs <= 0) throw new Error("timeout");
          const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), nextRemainingMs); });
          let next: IteratorResult<AssistantProviderEvent>;
          try { next = await Promise.race([iterator.next(), timeout]); } finally { if (timer) clearTimeout(timer); }
          if (next.done) break;
          const event = next.value;
          if (!event || typeof event !== "object") throw new Error("provider event invalid");
          if (event.type === "text_delta") {
            if (typeof event.text !== "string") throw new Error("provider text invalid");
            totalProviderChars += event.text.length; outputChars += event.text.length;
            if (totalProviderChars > maxOutputChars || outputChars > maxOutputChars) { yield { type: "error", requestId, code: "limit_exceeded" }; return; }
            yield { type: "text_delta", requestId, text: event.text };
            continue;
          }
          if (event.type === "done") { sawDone = true; continue; }
          if (event.type !== "tool_call") throw new Error("provider event invalid");
          sawToolCall = true;
          calls += 1;
          const call: ToolCall = event;
          if (typeof call.callId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(call.callId) || seenCalls.has(call.callId) || calls > maxToolCalls || jsonSize(call.input) > maxToolBytes) {
            yield { type: "error", requestId, code: calls > maxToolCalls ? "limit_exceeded" : "invalid_input" };
            if (typeof call.callId === "string") toolResults.push({ callId: call.callId.slice(0, 80), name: tools[0].name, result: { ok: false, code: "invalid_input" } });
            continue;
          }
          seenCalls.add(call.callId);
          const name = tools.find((tool) => tool.name === call.name)?.name;
          if (!name || !isAssistantToolAllowed(role, name)) {
            yield { type: "error", requestId, code: "forbidden" };
            toolResults.push({ callId: call.callId, name: String(call.name).slice(0, 80), result: { ok: false, code: "forbidden" } });
            continue;
          }
          if (readTools.has(name)) {
            let result: AssistantToolResult<unknown>;
            try { result = await executeRead(request.context, name, call.input); } catch {
              toolResults.push({ callId: call.callId, name, input: call.input, result: { ok: false, code: "unavailable" } });
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: false, code: "tool_error" };
              continue;
            }
            if (jsonSize(result) > maxToolBytes * 2) {
              toolResults.push({ callId: call.callId, name, input: call.input, result: { ok: false, code: "limit_exceeded" } });
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: false, code: "limit_exceeded" };
            } else {
              toolResults.push({ callId: call.callId, name, input: call.input, result });
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: result.ok, ...(!result.ok ? { code: result.code } : {}) };
            }
            continue;
          }
          if (writeTools.has(name)) {
            if (proposals >= 1) {
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: false, code: "limit_exceeded" };
              toolResults.push({ callId: call.callId, name, input: call.input, result: { ok: false, code: "limit_exceeded" } });
              continue;
            }
            let result: unknown;
            try { result = await proposeWrite(request.context, name as AssistantWriteToolName, call.input); } catch {
              toolResults.push({ callId: call.callId, name, input: call.input, result: { ok: false, code: "unavailable" } });
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: false, code: "tool_error" };
              continue;
            }
            if (result && typeof result === "object" && "ok" in result && result.ok === true && "confirmationId" in result) {
              proposals += 1;
              const proposal = result as unknown as { confirmationId: string; expiresAt: Date; preview: unknown };
              yield { type: "write_proposal", requestId, callId: call.callId, name, confirmationId: proposal.confirmationId, expiresAt: proposal.expiresAt.toISOString(), preview: proposal.preview, input: call.input };
            } else {
              const safe = resultForModel(result);
              yield { type: "tool_result", requestId, callId: call.callId, name, ok: Boolean(safe && typeof safe === "object" && "ok" in safe && safe.ok === true), code: safe && typeof safe === "object" && "code" in safe ? String(safe.code) : undefined };
            }
            toolResults.push({ callId: call.callId, name, input: call.input, result: resultForModel(result) });
            continue;
          }
          yield { type: "error", requestId, code: "forbidden" };
        }
      } catch (error) {
        const timedOut = error instanceof Error && error.message === "timeout";
        yield { type: "error", requestId, code: timedOut ? "timeout" : "provider_error" }; return;
      }
      if (!sawToolCall) { yield { type: "done", requestId }; return; }
      if (round === maxRounds - 1) { yield { type: "error", requestId, code: "limit_exceeded" }; return; }
      if (sawDone && toolResults.length === 0) { yield { type: "done", requestId }; return; }
    }
    yield { type: "done", requestId };
  };
}
