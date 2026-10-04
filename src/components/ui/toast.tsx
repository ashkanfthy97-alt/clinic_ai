"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type ToastKind = "success" | "error";

type Toast = { kind: ToastKind; text: string; seq: number } | null;

/**
 * Single-toast queue (DESIGN.md §8) as a tiny external store —
 * no state library in MVP (IMPLEMENTATION.md §6).
 * `seq` increments per toast so the host can re-trigger enter animation.
 */
let current: Toast = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(next: Toast) {
  current = next;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot(): Toast {
  return current;
}

function getServerSnapshot(): Toast {
  return null;
}

/** Imperative helper for server-action flows: showToast.success("…") */
export const showToast = {
  success: (text: string) => emit({ kind: "success", text, seq: ++seq }),
  error: (text: string) => emit({ kind: "error", text, seq: ++seq }),
};

function Icon({ kind }: { kind: ToastKind }) {
  return kind === "success" ? (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="text-success">
      <circle cx="8" cy="8" rx="7" ry="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="m5 8.2 2 2 4-4.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="text-danger">
      <circle cx="8" cy="8" rx="7" ry="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.5v4M8 11.5v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Bottom-end toast, 4s auto-dismiss (DESIGN.md §8). Bottom-end =
 * bottom-left in RTL via logical `end-4`. Enter animation via the
 * fade-up token; keyed by `seq` so consecutive toasts re-animate.
 */
export function Toaster() {
  const toast = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  // Tracks the seq we last rendered, so consecutive toasts re-run the
  // enter animation without needing setState inside the effect body.
  const [renderedSeq, setRenderedSeq] = useState(-1);

  // Auto-dismiss via the external store (an external system), not setState.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => emit(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Derive visibility during render — the recommended pattern instead of
  // "setState in effect". A new seq adjusts state directly while rendering.
  if (toast && toast.seq !== renderedSeq) {
    setRenderedSeq(toast.seq);
  }

  if (!toast) return null;

  return (
    <div
      key={toast.seq}
      role="status"
      aria-live="polite"
      className="fixed bottom-4 end-4 z-[60] flex animate-fade-up items-center gap-2.5 rounded-[12px] border border-hairline bg-surface px-4 py-3 shadow-panel"
    >
      <Icon kind={toast.kind} />
      <p className="text-[14.5px] text-ink">{toast.text}</p>
    </div>
  );
}
