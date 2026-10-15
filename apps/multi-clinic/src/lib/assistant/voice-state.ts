export type AssistantVoiceStatus = "idle" | "recording" | "transcribing" | "speaking" | "error";
export type AssistantVoiceState = { status: AssistantVoiceStatus; error: string | null };
export const initialAssistantVoiceState: AssistantVoiceState = { status: "idle", error: null };

export function assistantVoiceReducer(state: AssistantVoiceState, action: { type: "recording" | "transcribing" | "speaking" | "idle" } | { type: "error" }): AssistantVoiceState {
  if (action.type === "error") return { status: "error", error: "voice_unavailable" };
  return { status: action.type, error: null };
}
