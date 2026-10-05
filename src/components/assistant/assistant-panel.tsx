"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { AssistantConfirmation } from "@/components/assistant/assistant-confirmation";
import { Button } from "@/components/ui/button";
import { assistantPanelReducer, initialAssistantPanelState, type AssistantPanelProposal } from "@/lib/assistant/panel-state";
import { useAssistantVoice } from "@/components/assistant/use-assistant-voice";
import { t } from "@/lib/i18n";

type AssistantEvent = Record<string, unknown> & { type?: string };

export function AssistantPanel({ onClose, voiceEnabled }: { onClose: () => void; voiceEnabled: boolean }) {
  const [state, dispatch] = useReducer(assistantPanelReducer, { ...initialAssistantPanelState, open: true });
  const [draft, setDraft] = useState("");
  const [confirmationBusy, setConfirmationBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sendTextRef = useRef<(text: string) => void>(() => undefined);
  const voiceOriginRef = useRef(false);
  const voiceTranscript = useCallback((text: string) => { voiceOriginRef.current = true; sendTextRef.current(text); }, []);
  const voice = useAssistantVoice(voiceTranscript);

  useEffect(() => {
    inputRef.current?.focus();
    function trapTab(event: KeyboardEvent) {
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", trapTab);
    return () => document.removeEventListener("keydown", trapTab);
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [state.messages, state.proposal, state.error]);

  function close() {
    void voice.cancel();
    dispatch({ type: "close" });
    onClose();
  }

  async function sendMessageText(text: string) {
    const message = text.trim();
    const fromVoice = voiceOriginRef.current;
    voiceOriginRef.current = false;
    if (!message || state.loading) return;
    if (state.proposal) {
      const normalized = message.replace(/[ي]/g, "ی").replace(/[ك]/g, "ک").replace(/\s+/g, " ").trim();
      if (/^(بله|تایید|تأیید|تایید می‌کنم|تأیید می‌کنم|انجام بده|موافقم)$/.test(normalized)) {
        await submitConfirmation("confirm", state.proposal, fromVoice);
      } else if (/^(لغو|انصراف|نه)$/.test(normalized)) {
        await submitConfirmation("cancel", state.proposal, false);
      } else {
        dispatch({ type: "error", text: t.assistant.confirmFirst });
      }
      return;
    }
    dispatch({ type: "submit", text: message });
    if (message === draft.trim()) setDraft("");
    const requestId = crypto.randomUUID().replaceAll("-", "");
    let spokenReply = "";
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, requestId }),
      });
      if (!response.ok || !response.body) {
        let messageText: string = t.assistant.unavailable;
        try {
          const result = await response.json() as { code?: string };
          if (result.code === "assistant_unconfigured") messageText = t.assistant.providerPending;
        } catch { /* use the generic safe error */ }
        dispatch({ type: "error", text: messageText });
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let received = false;
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const item = JSON.parse(line) as AssistantEvent;
          if (item.type === "text_delta" && typeof item.text === "string") { received = true; spokenReply += item.text; dispatch({ type: "assistant-text", text: item.text }); }
          else if (item.type === "write_proposal" && typeof item.confirmationId === "string" && typeof item.name === "string") {
            received = true;
            const proposal = item as AssistantEvent & AssistantPanelProposal;
            const preview = proposal.preview as { summary?: unknown };
            if (typeof preview?.summary === "string") spokenReply = preview.summary;
            dispatch({ type: "proposal", proposal });
          } else if (item.type === "error") dispatch({ type: "error", text: t.assistant.unavailable });
        }
        if (done) break;
      }
      if (!received) dispatch({ type: "error", text: t.assistant.providerPending });
      else if (fromVoice && spokenReply) await voice.speak(spokenReply);
    } catch {
      dispatch({ type: "error", text: t.assistant.unavailable });
    } finally {
      dispatch({ type: "turn-done" });
    }
  }

  sendTextRef.current = (text) => { void sendMessageText(text); };

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendMessageText(draft);
  }

  async function submitConfirmation(action: "confirm" | "cancel", proposal: AssistantPanelProposal, speakResult = false) {
    setConfirmationBusy(true);
    try {
      const response = await fetch("/api/assistant/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "confirm"
          ? { action, confirmationId: proposal.confirmationId, tool: proposal.name, input: proposal.input }
          : { action, confirmationId: proposal.confirmationId }),
      });
      if (!response.ok) {
        dispatch({ type: "error", text: t.assistant.expired });
        dispatch({ type: "cancel-proposal" });
      } else {
        if (action === "confirm") dispatch({ type: "assistant-text", text: t.assistant.success });
        await response.json();
        dispatch({ type: "confirmed" });
        if (action === "confirm" && speakResult) await voice.speak(t.assistant.success);
      }
    } catch {
      dispatch({ type: "error", text: t.assistant.unavailable });
    } finally { setConfirmationBusy(false); }
  }

  return (
    <section ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="assistant-title" dir="rtl" className="fixed inset-x-3 bottom-20 z-50 flex max-h-[min(78dvh,720px)] flex-col overflow-hidden rounded-panel border border-hairline bg-surface shadow-panel sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[min(28rem,calc(100vw-2rem))]">
      <header className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3">
        <div><h2 id="assistant-title" className="text-h3">{t.assistant.title}</h2><p className="text-meta text-muted">{t.assistant.intro}</p></div>
        <Button variant="ghost" size="sm" type="button" aria-label={t.assistant.close} onClick={close}>×</Button>
      </header>
      <div aria-live="polite" aria-relevant="additions text" className="min-h-32 flex-1 space-y-3 overflow-y-auto p-4">
        {state.messages.length === 0 && <p className="rounded-field bg-sunken p-3 text-meta text-muted">{t.assistant.providerPending}</p>}
        {state.messages.map((item) => <p key={item.id} className={`max-w-[92%] whitespace-pre-wrap break-words rounded-panel p-3 text-sm ${item.role === "user" ? "ms-auto bg-primary text-white" : "me-auto bg-sunken text-ink"}`}>{item.text}</p>)}
        {state.proposal && <AssistantConfirmation proposal={state.proposal} busy={confirmationBusy} onConfirm={() => void submitConfirmation("confirm", state.proposal!)} onCancel={() => void submitConfirmation("cancel", state.proposal!)} />}
        {state.error && <p role="alert" className="rounded-field bg-danger-tint p-3 text-sm text-danger">{state.error}</p>}
        {state.loading && <p role="status" className="text-meta text-muted">{t.assistant.sending}</p>}
        <div ref={endRef} />
      </div>
      <div className="flex items-center gap-2 px-4 py-2 text-meta text-muted">
        {voiceEnabled ? <>
          <Button type="button" variant="ghost" size="sm" aria-label={voice.state.status === "recording" ? t.assistant.voiceStop : t.assistant.voiceStart} disabled={state.loading || voice.state.status === "transcribing"} onClick={() => voice.state.status === "recording" ? void voice.stop() : void voice.start()}>
            {voice.state.status === "recording" ? t.assistant.voiceStop : voice.state.status === "transcribing" ? t.assistant.voiceProcessing : voice.state.status === "speaking" ? t.assistant.voiceSpeaking : t.assistant.voiceStart}
          </Button>
          {(voice.state.status === "recording" || voice.state.status === "speaking") && <Button type="button" variant="ghost" size="sm" onClick={() => void voice.cancel()}>{t.assistant.voiceCancel}</Button>}
          {voice.state.status === "recording" && <span role="status">{t.assistant.voiceRecording}</span>}
          {voice.state.status === "error" && <span role="alert" className="text-danger">{t.assistant.voiceError}</span>}
        </> : <span>{t.assistant.voicePending}</span>}
      </div>
      <form onSubmit={(event) => void sendMessage(event)} className="flex items-end gap-2 border-t border-hairline p-3">
        <label className="sr-only" htmlFor="assistant-message">{t.assistant.inputLabel}</label>
        <textarea ref={inputRef} id="assistant-message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} rows={2} placeholder={t.assistant.inputPlaceholder} className="min-h-11 flex-1 resize-y rounded-field border border-hairline bg-surface px-3 py-2 text-sm" />
        <Button type="submit" disabled={state.loading || !draft.trim()}>{t.assistant.send}</Button>
      </form>
    </section>
  );
}
