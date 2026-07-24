"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Bottom sheet — Tailwind only, no UI libs (04-UIUX-BRIEF). Slides up from the
 * bottom, rounded top (radius 20, rounded-sheet), dim ink overlay. Closes on
 * overlay click and Escape. Detail sheets push over the tabs (03-APP-FLOW §1).
 */
export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Optional left-side header control (e.g. a back button). */
  leading?: React.ReactNode;
  /** Show the drag affordance above the header (switcher-style sheets). */
  grabHandle?: boolean;
  children: React.ReactNode;
}

export function Sheet({ open, onClose, title, leading, grabHandle, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div
      aria-hidden={!open}
      className={cn(
        "fixed inset-0 z-50 transition-opacity duration-200 motion-reduce:transition-none",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "absolute inset-x-0 bottom-0 mx-auto w-full max-w-[440px]",
          "rounded-t-sheet bg-surface shadow-[0_-8px_40px_rgba(31,29,27,0.18)]",
          "transition-transform duration-300 ease-out motion-reduce:transition-none",
          open ? "translate-y-0" : "translate-y-full",
        )}
      >
        {grabHandle && (
          <div className="flex justify-center pt-2.5" aria-hidden>
            <span className="h-1 w-9 rounded-pill bg-hairline" />
          </div>
        )}
        <div className={cn("flex items-center justify-between px-5 pb-2", grabHandle ? "pt-2" : "pt-4")}>
          <div className="flex items-center gap-2">
            {leading}
            <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto px-5 pb-8">{children}</div>
      </div>
    </div>
  );
}
