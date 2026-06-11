"use client";

import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { useOnlineStatus } from "@/lib/offline/online";
import { subscribeOutbox } from "@/lib/offline/outbox";

/**
 * Offline status banner (F8, 02-TRD §6B guarantee boundary). Shown only while
 * the device is offline; carries the honest message that offline saves are
 * provisional and sync on reconnect. Amber = a calm heads-up, not an error.
 * Sentence case, no exclamation, named tokens only (04-UIUX-BRIEF).
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  const [pending, setPending] = useState(0);

  useEffect(() => subscribeOutbox(setPending), []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 border-b border-amber-border bg-amber-tint px-6 py-2.5"
    >
      <CloudOff size={16} strokeWidth={1.75} className="shrink-0 text-amber" aria-hidden />
      <p className="text-[13px] leading-snug text-ink-2">
        You&apos;re offline.{" "}
        {pending > 0
          ? `${pending} change${pending === 1 ? "" : "s"} saved on this device — `
          : "Changes save on this device and "}
        we&apos;ll sync when you&apos;re back online.
      </p>
    </div>
  );
}
