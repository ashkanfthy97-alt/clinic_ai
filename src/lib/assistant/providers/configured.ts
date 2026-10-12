import "server-only";

import type { ConversationProvider } from "@/lib/assistant/providers/contracts";
import { createGeminiProvider } from "@/lib/assistant/providers/gemini";
import { createOpenAIResponsesProvider } from "@/lib/assistant/providers/openai-responses";

/** Selects a server-side provider without ever returning or logging credentials. */
export function getConfiguredAssistantProvider(env: NodeJS.ProcessEnv = process.env): ConversationProvider | null {
  const selected = (env.ASSISTANT_PROVIDER ?? "openai").trim().toLowerCase();
  try {
    if (selected === "gemini") {
      if (!env.GEMINI_API_KEY || !env.ASSISTANT_GEMINI_MODEL) return null;
      return createGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.ASSISTANT_GEMINI_MODEL });
    }
    if (selected === "openai") {
      if (!env.OPENAI_API_KEY || !env.ASSISTANT_OPENAI_MODEL) return null;
      return createOpenAIResponsesProvider({ apiKey: env.OPENAI_API_KEY, model: env.ASSISTANT_OPENAI_MODEL });
    }
  } catch { return null; }
  return null;
}
