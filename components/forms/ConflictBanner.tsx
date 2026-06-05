"use client";

import { TriangleAlert } from "lucide-react";
import type { ConflictDetails } from "@/lib/bookings";
import { conflictCopy } from "@/lib/bookings";

/**
 * Conflict banner (03-APP-FLOW Flow B). A blocked save is the product working,
 * not an error — calm brick-tint, names the conflicting guest + dates, offers
 * the three recovery actions. No exclamation marks (04-UIUX-BRIEF §3).
 */
export interface ConflictBannerProps {
  conflict: ConflictDetails;
  onPickAnotherRoom: () => void;
  onChangeDates: () => void;
  onViewConflict: () => void;
}

export function ConflictBanner({
  conflict,
  onPickAnotherRoom,
  onChangeDates,
  onViewConflict,
}: ConflictBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-card border border-brick/30 bg-brick-tint p-4"
    >
      <div className="flex gap-3">
        <TriangleAlert size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brick" />
        <div>
          <p className="text-[14px] font-medium text-ink">That room is taken</p>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {conflictCopy(conflict.guestName, conflict.checkIn, conflict.checkOut)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onPickAnotherRoom}
          className="rounded-pill border border-hairline bg-surface px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
        >
          Pick another room
        </button>
        <button
          type="button"
          onClick={onChangeDates}
          className="rounded-pill border border-hairline bg-surface px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
        >
          Change dates
        </button>
        <button
          type="button"
          onClick={onViewConflict}
          className="rounded-pill px-3 py-2 text-[13px] font-medium text-brick hover:bg-brick/10"
        >
          View conflict
        </button>
      </div>
    </div>
  );
}
