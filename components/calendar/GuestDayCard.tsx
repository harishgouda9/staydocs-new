"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BedDouble, CalendarDays, Pencil, Phone, StickyNote, X } from "lucide-react";
import type { ActiveBooking } from "@/lib/bookings";
import { SOURCE_DOT, SOURCE_LABEL } from "@/lib/sources";
import { cn, formatDateIN, formatINR, nightsBetween } from "@/lib/utils";

/**
 * GuestDayCard (C2) — the panel that slides up when the owner taps a BOOKED date
 * in the room calendar. It answers "who is in this room, and is there anything I
 * need to remember?" at a glance: guest identity, the source in words, the stay,
 * money owed, and — highlighted — the note for the stay. Pure presentation; the
 * calendar owns when it opens/closes.
 *
 * Motion: a brief backdrop fade + sheet rise, then the inner blocks rise in a
 * gentle stagger. All animations fall back to the static result under
 * prefers-reduced-motion (`motion-reduce:animate-none`).
 */
export function GuestDayCard({
  booking,
  date,
  onClose,
}: {
  booking: ActiveBooking;
  /** The night the owner tapped — highlighted within the stay. */
  date: string;
  onClose: () => void;
}) {
  // Lock body scroll + close on Escape while open (mirrors the shared Sheet).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const nights = nightsBetween(booking.check_in, booking.check_out);
  const total = booking.total_amount;
  const paid = booking.paid_amount ?? 0;
  const balance = total != null ? total - paid : null;
  const initial = booking.guest_name.charAt(0).toUpperCase();
  const note = booking.notes?.trim();

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/40 animate-fade-in motion-reduce:animate-none"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Guest details"
        className={cn(
          "absolute inset-x-0 bottom-0 mx-auto w-full max-w-[440px]",
          "rounded-t-sheet bg-surface shadow-[0_-8px_40px_rgba(31,29,27,0.18)]",
          "animate-sheet-up motion-reduce:animate-none",
        )}
      >
        {/* Grabber */}
        <div className="flex justify-center pt-3">
          <span className="h-1 w-9 rounded-full bg-hairline" aria-hidden />
        </div>

        <div className="space-y-4 px-5 pb-8 pt-3">
          {/* Header: avatar + name + source chip + close */}
          <div className="flex items-start gap-3 animate-rise-in motion-reduce:animate-none">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[18px] font-medium text-ink"
              aria-hidden
            >
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[19px] font-semibold text-ink">{booking.guest_name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
                  <span className={cn("h-1.5 w-1.5 rounded-full", SOURCE_DOT[booking.source])} aria-hidden />
                  {SOURCE_LABEL[booking.source]}
                </span>
                {booking.guest_phone && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-ink-3">
                    <Phone size={12} strokeWidth={1.75} aria-hidden />
                    {booking.guest_phone}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 -mt-1 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>

          {/* Stay */}
          <div
            className="space-y-2.5 rounded-card border border-hairline bg-surface-muted/40 p-4 animate-rise-in motion-reduce:animate-none"
            style={{ animationDelay: "60ms" }}
          >
            <InfoRow icon={BedDouble} label="Room">
              {booking.room_name}
            </InfoRow>
            <InfoRow icon={CalendarDays} label="Stay">
              {formatDateIN(booking.check_in)} – {formatDateIN(booking.check_out)}
              {nights > 0 ? ` · ${nights} ${nights === 1 ? "night" : "nights"}` : null}
            </InfoRow>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[12px] text-ink-3">Tapped</span>
              <span className="rounded-pill bg-sage-bg px-2 py-0.5 text-[12px] font-medium text-sage">
                {formatDateIN(date)}
              </span>
            </div>
          </div>

          {/* Note — the highlighted callout */}
          {note ? (
            <div
              className="relative overflow-hidden rounded-card border border-amber-border bg-amber-tint px-4 py-3.5 animate-rise-in motion-reduce:animate-none"
              style={{ animationDelay: "120ms" }}
            >
              <div className="flex items-center gap-1.5">
                <StickyNote size={14} strokeWidth={1.75} className="text-amber" aria-hidden />
                <span className="text-[11px] font-medium uppercase tracking-widest text-amber">Note</span>
              </div>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{note}</p>
            </div>
          ) : (
            <div
              className="rounded-card border border-dashed border-hairline px-4 py-3.5 text-[13px] text-ink-3 animate-rise-in motion-reduce:animate-none"
              style={{ animationDelay: "120ms" }}
            >
              No note added for this stay.
            </div>
          )}

          {/* Money (only when an amount is recorded) */}
          {total != null && (
            <div
              className="flex items-center justify-between rounded-card border border-hairline bg-surface px-4 py-3 animate-rise-in motion-reduce:animate-none"
              style={{ animationDelay: "160ms" }}
            >
              <span className="text-[13px] text-ink-2">{formatINR(total)} total</span>
              {balance != null && balance > 0 ? (
                <span className="text-[13px] font-medium text-amber">{formatINR(balance)} pending</span>
              ) : (
                <span className="text-[13px] font-medium text-sage">Paid in full</span>
              )}
            </div>
          )}

          {/* Actions */}
          <div
            className="grid grid-cols-2 gap-3 animate-rise-in motion-reduce:animate-none"
            style={{ animationDelay: "200ms" }}
          >
            <Link
              href={`/bookings/${booking.id}`}
              className="flex h-input items-center justify-center rounded-pill border border-hairline bg-surface text-[15px] font-semibold text-ink hover:bg-surface-muted"
            >
              View booking
            </Link>
            <Link
              href={`/bookings/${booking.id}/edit`}
              className="flex h-input items-center justify-center gap-2 rounded-pill bg-ink text-[15px] font-semibold text-surface hover:bg-ink/90"
            >
              <Pencil size={17} strokeWidth={1.75} aria-hidden />
              Edit
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof BedDouble;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-surface text-ink-3" aria-hidden>
        <Icon size={15} strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
        <span className="text-[12px] text-ink-3">{label}</span>
        <span className="truncate text-right text-[14px] font-medium text-ink">{children}</span>
      </div>
    </div>
  );
}
