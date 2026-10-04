"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { cx } from "@/lib/cx";

/**
 * Modal dialog (DESIGN.md §8): max-w 560, title + one paragraph of
 * context, footer slot. Focus is trapped lightly (initial focus + Escape
 * + backdrop click); full trap comes with the flows that need it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  placement = "center",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  placement?: "center" | "end";
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Initial focus inside the panel
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      ref={panelRef}
      className={cx(
        "fixed inset-0 z-50 flex outline-none",
        placement === "end"
          ? "items-end justify-center p-0 sm:items-stretch sm:justify-start"
          : "items-end justify-center p-4 sm:items-center",
      )}
    >
      {/* Backdrop */}
      <button
        aria-label={t.a11y.close}
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-ink/35"
      />

      <div
        className={cx(
          placement === "end"
            ? "relative w-full max-h-[90dvh] overflow-y-auto rounded-t-[18px] bg-surface shadow-panel sm:h-dvh sm:max-h-none sm:max-w-[460px] sm:rounded-t-none sm:rounded-s-[18px]"
            : "relative w-full max-w-[560px] animate-fade-up rounded-[18px] bg-surface shadow-panel",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 className="text-h2 text-ink">{title}</h2>
            {description ? (
              <p className="mt-1 text-[15px] leading-7 text-muted">{description}</p>
            ) : null}
          </div>
          <button
            onClick={onClose}
            aria-label={t.a11y.close}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            {/* × */}
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {children ? <div className="px-6 py-4">{children}</div> : null}

        {footer ? (
          <div className="flex items-center justify-start gap-3 px-6 pb-6 pt-2">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
