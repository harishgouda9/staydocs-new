"use client";

import Link from "next/link";
import { AlertTriangle, CloudOff } from "lucide-react";
import type { ActiveBooking } from "@/lib/bookings";
import type { BookingSource } from "@/lib/database.types";
import { cn, formatDateIN } from "@/lib/utils";

/** Source dot color (Tailwind token, never a raw hex) — muted channel dots only. */
const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

/**
 * BookingCardCompact (T1) — the slim, tappable booking row the Today screen renders
 * in the check-in/out list and the search results. A single line of identity (name)
 * + a muted secondary line (room · dates), wrapped in a Link to the booking detail
 * (B2). Heavier metadata (status pill, amount, nights) lives on the full BookingCard
 * the list/detail screens use; Today stays scannable at front-desk speed.
 */
export function BookingCardCompact({ booking }: { booking: ActiveBooking }) {
  return (
    <Link
      href={`/bookings/${booking.id}`}
      className={cn(
        "flex items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3",
        "transition-colors hover:bg-surface-muted active:bg-surface-muted",
        booking._pending && "opacity-70",
      )}
    >
      <span
        className={cn("h-2 w-2 shrink-0 rounded-full", SOURCE_DOT[booking.source])}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-ink">{booking.guest_name}</p>
        <p className="mt-0.5 truncate text-[13px] text-ink-2">
          {booking.room_name} · {formatDateIN(booking.check_in)} – {formatDateIN(booking.check_out)}
        </p>
      </div>

      {/* Offline / sync state (F8) — mirrors the full card's quiet status hints. */}
      {booking._needsAttention ? (
        <span className="flex shrink-0 items-center gap-1 text-[12px] text-brick">
          <AlertTriangle size={13} strokeWidth={1.75} aria-hidden />
          Attention
        </span>
      ) : booking._pendingSync ? (
        <span className="flex shrink-0 items-center gap-1 text-[12px] text-ink-3">
          <CloudOff size={13} strokeWidth={1.75} aria-hidden />
          Offline
        </span>
      ) : booking._pending ? (
        <span className="shrink-0 text-[12px] text-ink-3">Saving…</span>
      ) : null}
    </Link>
  );
}
