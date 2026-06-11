"use client";

import Link from "next/link";
import { AlertTriangle, CloudOff } from "lucide-react";
import type { ActiveBooking } from "@/lib/bookings";
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import { cn, formatDateIN, formatINR, nightsBetween } from "@/lib/utils";

/** Source dot color (Tailwind token, never a raw hex). */
const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

const SOURCE_LABEL: Record<BookingSource, string> = {
  walk_in: "Walk-in",
  call: "Call",
  direct: "Direct",
  airbnb: "Airbnb",
  booking: "Booking.com",
  agoda: "Agoda",
  mmt: "MakeMyTrip",
};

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

      {/* Row 2: room + source dot */}
      <div className="mt-1 flex items-center gap-1.5">
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", SOURCE_DOT[booking.source])}
          aria-hidden="true"
        />
        <p className="text-[13px] text-ink-2">
          {booking.room_name} · {SOURCE_LABEL[booking.source]}
        </p>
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
