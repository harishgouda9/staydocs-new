"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CloudOff } from "lucide-react";
import { BookingCardMenu } from "@/components/today/BookingCardMenu";
import type { ActiveBooking } from "@/lib/bookings";
import { SOURCE_DOT, SOURCE_LABEL } from "@/lib/sources";
import { cn, formatDateIN } from "@/lib/utils";

/**
 * BookingCardCompact (T1) — the slim, tappable booking row the Today screen renders
 * in the check-in/out list and the search results. The main body is a Link to the
 * booking detail (B2); a 3-dot menu (edit / cancel) sits beside it as a sibling so
 * tapping it never navigates. Identity (name) sits next to a source chip that names
 * the platform in words — Direct, Airbnb, MakeMyTrip — not just a coloured dot.
 */
export function BookingCardCompact({ booking }: { booking: ActiveBooking }) {
  // While this row's menu is open, lift it above the following rows so the
  // dropdown is never painted behind the next card.
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={cn(
        "relative rounded-card border border-hairline bg-surface transition-colors",
        "hover:bg-surface-muted",
        menuOpen ? "z-20" : "z-0",
        booking._pending && "opacity-70",
      )}
    >
      <Link
        href={`/bookings/${booking.id}`}
        className="flex items-center gap-3 rounded-card px-4 py-3 pr-11 active:bg-surface-muted"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[15px] font-medium text-ink">{booking.guest_name}</p>
            <SourceChip source={booking.source} />
          </div>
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

      <BookingCardMenu booking={booking} onOpenChange={setMenuOpen} />
    </div>
  );
}

/** A small chip naming the booking source in words, with its muted channel dot. */
function SourceChip({ source }: { source: ActiveBooking["source"] }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-2">
      <span className={cn("h-1.5 w-1.5 rounded-full", SOURCE_DOT[source])} aria-hidden="true" />
      {SOURCE_LABEL[source]}
    </span>
  );
}
