"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw } from "lucide-react";
import { useDemoMode } from "@/lib/hooks/useDemoMode";
import { useToast } from "@/components/ui/Toast";
import { bookingKeys } from "@/lib/hooks/keys";
import { notificationKeys } from "@/lib/hooks/useNotifications";
import { channelKeys } from "@/lib/hooks/useChannels";
import { cn } from "@/lib/utils";

/**
 * Manual sync (T1 top bar) — 36×36 amber-tint circle, Lucide refresh-cw. Pulls
 * the owner's OTA calendars on demand by POSTing /api/sync/manual (Phase 7), then
 * refreshes the bookings/notifications/channels caches so anything new lands on
 * Today immediately.
 *
 * States: idle → syncing (spin) → success (brief sage check) | error (brief brick).
 * Every outcome speaks in outcome words, never codes (04-UIUX-BRIEF):
 *   - 200            → "Synced — {n} new bookings"
 *   - 404 (no route / no channels) → "Connect a channel first to sync", stays idle
 *   - anything else  → "Couldn't sync — try again"
 * Demo mode is disabled (no channels exist) and explains how to connect.
 */
type Status = "idle" | "syncing" | "success" | "error";

const DEMO_TOAST =
  "Sync needs a connected channel. Create an account to connect your channels.";
const NO_CHANNEL_TOAST = "Connect a channel first to sync";
const ERROR_TOAST = "Couldn't sync — try again";

export function SyncPill() {
  const demo = useDemoMode();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("idle");
  const revertTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (revertTimer.current) clearTimeout(revertTimer.current);
    },
    [],
  );

  function flash(next: "success" | "error") {
    setStatus(next);
    if (revertTimer.current) clearTimeout(revertTimer.current);
    revertTimer.current = setTimeout(() => setStatus("idle"), 1400);
  }

  async function handleSync() {
    // Demo has no channels — explain, don't pretend to sync.
    if (demo) {
      toast(DEMO_TOAST);
      return;
    }
    if (status === "syncing") return;

    setStatus("syncing");
    try {
      const res = await fetch("/api/sync/manual", { method: "POST" });

      // 404 = the route isn't there yet (pre-Phase-7) OR no channel is connected.
      // Both mean the same thing to the owner: connect a channel first.
      if (res.status === 404) {
        setStatus("idle");
        toast(NO_CHANNEL_TOAST);
        return;
      }
      if (!res.ok) {
        flash("error");
        toast(ERROR_TOAST);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { imported?: number };
      const n = typeof data.imported === "number" ? data.imported : 0;

      // New OTA bookings may have landed — refresh what Today/bell/channels show.
      await queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      queryClient.invalidateQueries({ queryKey: channelKeys.all });

      flash("success");
      toast(`Synced — ${n} new booking${n === 1 ? "" : "s"}`, "success");
    } catch {
      flash("error");
      toast(ERROR_TOAST);
    }
  }

  const label = status === "syncing" ? "Syncing" : "Sync calendars";

  return (
    <button
      type="button"
      onClick={handleSync}
      disabled={status === "syncing"}
      aria-disabled={demo || undefined}
      aria-busy={status === "syncing"}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
        demo
          ? "bg-surface-muted text-ink-3"
          : status === "success"
            ? "bg-sage-bg text-sage"
            : status === "error"
              ? "bg-brick-tint text-brick"
              : "bg-amber-tint text-amber",
      )}
    >
      {status === "success" ? (
        <Check size={18} strokeWidth={1.75} />
      ) : (
        <RefreshCw
          size={18}
          strokeWidth={1.75}
          className={cn(status === "syncing" && "animate-spin motion-reduce:animate-none")}
        />
      )}
    </button>
  );
}
