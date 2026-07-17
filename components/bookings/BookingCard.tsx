"use client";

import Link from "next/link";
import { AlertTriangle, CloudOff } from "lucide-react";
import { SourceBadge } from "@/components/bookings/SourceBadge";
import type { ActiveBooking } from "@/lib/bookings";
import type { BookingStatus } from "@/lib/database.types";
import { cn, formatDateIN, formatINR, nightsBetween } from "@/lib/utils";

/** Status pill (04-UIUX-BRIEF §9 — confirmed sage, pending amber, cancelled brick). */
const STATUS_PILL: Record<BookingStatus, { wrap: string; dot: string; label: string }> = {
  confirmed: { wrap: "bg-sage-bg text-sage", dot: "bg-sage", label: "Confirmed" },
  pending: { wrap: "bg-amber-tint text-amber", dot: "bg-amber", label: "Pending" },
  cancelled: { wrap: "bg-brick-tint text-brick", dot: "bg-brick", label: "Cancelled" },
};

export function BookingCard({ booking }: { booking: ActiveBooking }) {
  const nights = nightsBetween(booking.check_in, booking.check_out);
  const pill = STATUS_PILL[booking.status];
  const balance =
    booking.total_amount != null && booking.paid_amount != null
      ? booking.total_amount - booking.paid_amount
      : null;

  return (
    <Link
      href={`/bookings/${booking.id}`}
      className={cn(
        "block rounded-card border border-hairline bg-surface p-4",
        "transition-colors hover:bg-surface-muted active:bg-surface-muted",
        booking._pending && "opacity-70",
      )}
    >
      {/* Row 1: name + status pill */}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[15px] font-semibold text-ink leading-snug">{booking.guest_name}</p>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5",
            "text-[12px] font-medium",
            pill.wrap,
          )}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", pill.dot)} />
          {pill.label}
        </span>
      </div>

      {/* Row 2: room + highlighted source */}
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <p className="min-w-0 truncate text-[13px] text-ink-2">{booking.room_name}</p>
        <span className="text-[13px] text-ink-3" aria-hidden="true">
          ·
        </span>
        <SourceBadge source={booking.source} size="sm" />
      </div>

      {/* Row 3: dates + nights */}
      <p className="mt-2 text-[13px] text-ink-2">
        {formatDateIN(booking.check_in)} – {formatDateIN(booking.check_out)}
        {nights > 0 ? ` · ${nights} ${nights === 1 ? "night" : "nights"}` : null}
      </p>

      {/* Row 4: amount (only if recorded) */}
      {booking.total_amount != null && (
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[13px] font-medium text-ink">
            {formatINR(booking.total_amount)}
          </span>
          {balance != null && balance > 0 && (
            <span className="text-[12px] text-amber">{formatINR(balance)} pending</span>
          )}
          {balance != null && balance <= 0 && (
            <span className="text-[12px] text-sage">Paid in full</span>
          )}
        </div>
      )}

      {/* Row 5: offline sync state (F8) — saved-offline or a sync conflict */}
      {(booking._needsAttention || booking._pendingSync) && (
        <div className="mt-2 flex items-center gap-1.5">
          {booking._needsAttention ? (
            <>
              <AlertTriangle size={13} strokeWidth={1.75} className="text-brick" aria-hidden />
              <span className="text-[12px] text-brick">Needs attention — sync conflict</span>
            </>
          ) : (
            <>
              <CloudOff size={13} strokeWidth={1.75} className="text-ink-3" aria-hidden />
              <span className="text-[12px] text-ink-3">Saved offline — will sync</span>
            </>
          )}
        </div>
      )}
    </Link>
  );
}
