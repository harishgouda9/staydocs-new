"use client";

/**
 * Drains the offline write queue on reconnect (F8, 02-TRD §6B). On `online` (and
 * once on mount, to flush anything a previous session left), it replays the
 * outbox oldest-first through the SAME conflict-checked server actions a live
 * write uses — so Layer 2/3 re-run and a sync-time double-booking is caught.
 *
 *   synced   → drop the queued item; the post-replay refetch shows the real row.
 *   conflict → capture to sync_conflicts (reportOfflineConflict) + alert the
 *              owner, and park the item. The entry is NEVER dropped — it surfaces
 *              in the channels conflict UI (the Phase 7 surface) to resolve.
 *   blocked  → quota hit; park (won't succeed on retry).
 *   retry    → transient; bump attempts and try on the next reconnect.
 *
 * Demo mode never reaches here (it never hits the network). Mounted inside the
 * QueryProvider so it can reconcile caches after a batch.
 */
import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isDemoMode } from "@/lib/demo-mode";
import {
  cancelBooking,
  createBooking,
  markBalancePaid,
  updateBooking,
} from "@/lib/actions/bookings";
import { setDayOverrides } from "@/lib/actions/overrides";
import { reportOfflineConflict } from "@/lib/actions/sync";
import { allItems, bumpAttempt, removeItem, updateItem } from "@/lib/offline/outbox";
import { canRetry, replayOutbox, type ReplayRunners, type ReplaySinks } from "@/lib/offline/replay";
import { isOffline } from "@/lib/offline/online";
import { bookingKeys } from "@/lib/hooks/keys";
import { channelKeys } from "@/lib/hooks/useChannels";

export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const running = useRef(false);

  const runSync = useCallback(async () => {
    if (isDemoMode() || isOffline() || running.current) return;

    const items = await allItems();
    const drainable = items.filter((i) => i.status !== "conflict" && canRetry(i));
    if (drainable.length === 0) return;

    running.current = true;
    try {
      const runners: ReplayRunners = {
        create: (input) => createBooking(input),
        update: (input) => updateBooking(input),
        cancel: (propertyId, id) => cancelBooking(propertyId, id),
        markPaid: (propertyId, id) => markBalancePaid(propertyId, id),
        block: (input) => setDayOverrides(input),
      };

      const sinks: ReplaySinks = {
        onSynced: async (item) => {
          await removeItem(item.id);
        },
        onConflict: async (item, conflict) => {
          // The booking that lost a sync-time race carries enough to capture it.
          const p = item.payload;
          const booking =
            p.kind === "create" ? p.input : p.kind === "update" ? p.input : null;
          if (booking) {
            await reportOfflineConflict({
              clientId: item.clientId,
              roomId: booking.roomId,
              guestName: booking.guestName,
              checkIn: booking.checkIn,
              checkOut: booking.checkOut,
              conflictingBookingId: conflict?.bookingId,
            });
          }
          await updateItem(item.id, {
            status: "conflict",
            lastError: "Clashes with another booking — resolve in channels.",
          });
        },
        onBlocked: async (item, friendly) => {
          await bumpAttempt(item, "failed", friendly);
        },
        onRetry: async (item, error) => {
          await bumpAttempt(item, "failed", error);
        },
        onAuthStop: async () => {
          // Session expired — leave the queue intact; a later reconnect (after the
          // owner signs in again) replays it. Nothing to do here.
        },
      };

      await replayOutbox(drainable, runners, sinks);
    } finally {
      running.current = false;
      // Reconcile against server truth now that we're online: synced rows become
      // real, conflicting rows drop from the active cache (preserved in
      // sync_conflicts / channels), and blocks/prices refresh.
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
      queryClient.invalidateQueries({ queryKey: channelKeys.all });
    }
  }, [queryClient]);

  useEffect(() => {
    void runSync();
    const onOnline = () => void runSync();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [runSync]);

  return <>{children}</>;
}
