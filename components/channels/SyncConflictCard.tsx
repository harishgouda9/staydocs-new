"use client";

import { AlertTriangle, Check } from "lucide-react";
import type { ConflictRow } from "@/lib/hooks/useChannels";
import { otaLabel } from "@/lib/ical/channels";
import type { BookingSource } from "@/lib/database.types";
import { formatDateIN } from "@/lib/utils";

/**
 * An open import conflict (03-APP-FLOW Flow F Part 1, §9). An overlapping OTA
 * booking is never silently dropped — it surfaces here for the owner to resolve
 * (which stay wins is their call). Brick tint = needs attention, not an error.
 */
export function SyncConflictCard({
  conflict,
  channelType,
  roomName,
  onResolve,
  resolving,
}: {
  conflict: ConflictRow;
  channelType?: BookingSource;
  roomName?: string;
  onResolve: (id: string) => void;
  resolving: boolean;
}) {
  const site = channelType ? otaLabel(channelType) : "An online site";
  const dates =
    conflict.incoming_check_in && conflict.incoming_check_out
      ? `${formatDateIN(conflict.incoming_check_in)} – ${formatDateIN(conflict.incoming_check_out)}`
      : "those dates";

  return (
    <div className="rounded-card border border-brick/30 bg-brick-tint p-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brick" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-ink">Sync conflict — resolve</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
            A {site} booking{roomName ? ` for ${roomName}` : ""} ({dates}) clashes with a booking you already
            have. Pick which one stays, then mark this resolved.
          </p>
          <button
            type="button"
            onClick={() => onResolve(conflict.id)}
            disabled={resolving}
            className="mt-3 inline-flex items-center gap-1.5 rounded-pill bg-ink px-3 py-2 text-[13px] font-medium text-surface hover:bg-ink/90 disabled:opacity-50"
          >
            <Check size={15} strokeWidth={1.75} />
            Mark resolved
          </button>
        </div>
      </div>
    </div>
  );
}
