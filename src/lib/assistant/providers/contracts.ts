import type { AssistantRole, AssistantToolName } from "@/lib/assistant/policy";

export type AssistantToolDescriptor = {
  name: AssistantToolName;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: false;
  };
};

export type AssistantToolResultEntry = {
  callId: string;
  name: string;
  input?: unknown;
  result: unknown;
};

export type AssistantTurnInput = {
  requestId: string;
  role: AssistantRole;
  message: string;
  tools: readonly AssistantToolDescriptor[];
  toolResults: readonly AssistantToolResultEntry[];
};

export type AssistantProviderEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_call"; callId: string; name: string; input: unknown }
  | { type: "done" };

export interface ConversationProvider {
  streamTurn(input: AssistantTurnInput, signal: AbortSignal): AsyncIterable<AssistantProviderEvent>;
}

export type AssistantTurnEvent =
  | { type: "text_delta"; requestId: string; text: string }
  | { type: "tool_result"; requestId: string; callId: string; name: AssistantToolName; ok: boolean; code?: string }
  | { type: "write_proposal"; requestId: string; callId: string; name: AssistantToolName; confirmationId: string; expiresAt: string; preview: unknown; input: unknown }
  | { type: "done"; requestId: string }
  | { type: "error"; requestId: string; code: "invalid_input" | "forbidden" | "provider_error" | "timeout" | "tool_error" | "limit_exceeded" };
