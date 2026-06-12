"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Toast — the app's transient action feedback (04-UIUX-BRIEF: "every action has
 * loading/success/failure states"). Tailwind only, no UI libs. A pill at the
 * bottom (above the nav), auto-dismissing, tap-to-close, colour by tone:
 *   default = ink · success = sage · error = brick.
 * Sentence-case copy, no emoji, no exclamation marks (product-copy rules).
 *
 * Mounted once in the tabs shell; reach it with `useToast()` from any tab.
 */
export type ToastTone = "default" | "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Show a toast. Must be used under <ToastProvider> (the tabs shell mounts one). */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within <ToastProvider>");
  return ctx;
}

const DURATION_MS = 3200;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setItems((cur) => cur.filter((t) => t.id !== id));
    const handle = timers.current.get(id);
    if (handle) {
      clearTimeout(handle);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = "default") => {
      const id = nextId.current++;
      setItems((cur) => [...cur, { id, message, tone }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), DURATION_MS),
      );
    },
    [dismiss],
  );

  // Clear any pending timers if the provider unmounts.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <Toaster items={items} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function Toaster({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[100px] z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onDismiss(t.id)}
          role="status"
          aria-live="polite"
          className={cn(
            "pointer-events-auto flex w-full max-w-[400px] items-center gap-2.5 rounded-pill px-4 py-3 text-left text-[14px] font-medium text-surface shadow-[0_8px_30px_rgba(31,29,27,0.22)]",
            t.tone === "success" && "bg-sage",
            t.tone === "error" && "bg-brick",
            t.tone === "default" && "bg-ink",
          )}
        >
          {t.tone === "success" && <Check size={17} strokeWidth={1.75} className="shrink-0" />}
          {t.tone === "error" && <TriangleAlert size={17} strokeWidth={1.75} className="shrink-0" />}
          <span className="flex-1">{t.message}</span>
        </button>
      ))}
    </div>
  );
}
