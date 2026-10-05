export type AssistantPanelMessage = { id: string; role: "user" | "assistant"; text: string };
export type AssistantPanelProposal = { requestId: string; callId: string; name: string; confirmationId: string; expiresAt: string; preview: unknown; input: unknown };
export type AssistantPanelState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  messages: AssistantPanelMessage[];
  proposal: AssistantPanelProposal | null;
};

export const initialAssistantPanelState: AssistantPanelState = {
  open: false,
  loading: false,
  error: null,
  messages: [],
  proposal: null,
};

export type AssistantPanelAction =
  | { type: "open" }
  | { type: "close" }
  | { type: "submit"; text: string }
  | { type: "assistant-text"; text: string }
  | { type: "proposal"; proposal: AssistantPanelProposal }
  | { type: "error"; text: string }
  | { type: "turn-done" }
  | { type: "confirmed" }
  | { type: "cancel-proposal" };

export function assistantPanelReducer(state: AssistantPanelState, action: AssistantPanelAction): AssistantPanelState {
  switch (action.type) {
    case "open": return { ...state, open: true, error: null };
    case "close": return initialAssistantPanelState;
    case "submit": {
      const text = action.text.trim().slice(0, 4_000);
      if (!text || state.loading) return state;
      return { ...state, loading: true, error: null, messages: [...state.messages, { id: crypto.randomUUID(), role: "user", text }] };
    }
    case "assistant-text": {
      if (!action.text || action.text.length > 12_000) return state;
      const last = state.messages.at(-1);
      if (last?.role === "assistant") return { ...state, messages: [...state.messages.slice(0, -1), { ...last, text: `${last.text}${action.text}` }] };
      return { ...state, messages: [...state.messages, { id: crypto.randomUUID(), role: "assistant", text: action.text }] };
    }
    case "proposal": return { ...state, proposal: action.proposal, loading: false };
    case "error": return { ...state, loading: false, error: action.text };
    case "turn-done": return { ...state, loading: false };
    case "confirmed": return { ...state, loading: false, proposal: null };
    case "cancel-proposal": return { ...state, proposal: null };
    default: return state;
  }
}
