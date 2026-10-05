"use client";

import { useEffect, useRef, useState } from "react";

import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function AssistantLauncher({ voiceEnabled }: { voiceEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  const launchRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) launchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      {open && <AssistantPanel voiceEnabled={voiceEnabled} onClose={() => setOpen(false)} />}
      <Button ref={launchRef} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="fixed bottom-4 left-4 z-40 shadow-panel md:bottom-6 md:left-6">
        <span aria-hidden="true">✦</span>{t.assistant.launch}
      </Button>
    </>
  );
}
