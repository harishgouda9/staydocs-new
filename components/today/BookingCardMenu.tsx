"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useCancelBooking } from "@/lib/hooks/useBookingMutations";
import type { ActiveBooking } from "@/lib/bookings";
import { cn } from "@/lib/utils";

/**
 * The 3-dot actions menu on a Today booking row (T1). Sits as a sibling of the
 * card's Link — never inside it — so tapping the menu never navigates. Offers
 * Edit (→ the edit route) and Cancel. Cancel is the app's soft "delete": a
 * booking is marked cancelled, never removed (F1, cancel-not-delete), behind a
 * one-step confirm so it can't fire by accident.
 */
export function BookingCardMenu({
  booking,
  onOpenChange,
}: {
  booking: ActiveBooking;
  /** Notifies the card so it can lift its stacking while the menu is open. */
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const cancel = useCancelBooking();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setConfirming(false);
  };

  // Keep the card informed so it can raise its z-index above the next row.
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  // Close on an outside tap or Escape (only while open).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="absolute right-1.5 top-1/2 -translate-y-1/2">
      <button
        type="button"
        aria-label="Booking options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setConfirming(false);
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-pill transition-colors",
          open ? "bg-surface-muted text-ink-2" : "text-ink-3 hover:bg-surface-muted hover:text-ink-2",
        )}
      >
        <MoreVertical size={18} strokeWidth={1.75} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Booking actions"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "absolute right-0 top-11 z-30 w-52 origin-top-right overflow-hidden rounded-card",
            "border border-hairline bg-surface shadow-[0_12px_36px_rgba(31,29,27,0.18)]",
            "animate-pop-in motion-reduce:animate-none",
          )}
        >
          {confirming ? (
            <div className="p-3">
              <p className="text-[13px] font-medium text-ink">Cancel this booking?</p>
              <p className="mt-1 text-[12px] text-ink-2">It is marked cancelled, never deleted.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="h-9 rounded-pill border border-hairline bg-surface text-[13px] font-medium text-ink hover:bg-surface-muted"
                >
                  Keep it
                </button>
                <button
                  type="button"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(booking.id, { onSuccess: close })}
                  className="h-9 rounded-pill bg-brick text-[13px] font-medium text-surface hover:bg-brick/90 disabled:opacity-50"
                >
                  Yes, cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <MenuItem
                icon={Pencil}
                label="Edit booking"
                onClick={() => {
                  close();
                  router.push(`/bookings/${booking.id}/edit`);
                }}
              />
              <div className="h-px bg-hairline" aria-hidden />
              <MenuItem icon={Trash2} label="Cancel booking" tone="brick" onClick={() => setConfirming(true)} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  tone = "ink",
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  tone?: "ink" | "brick";
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 px-3.5 py-3 text-left text-[14px] font-medium transition-colors",
        "hover:bg-surface-muted active:bg-surface-muted",
        tone === "brick" ? "text-brick" : "text-ink",
      )}
    >
      <Icon size={17} strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  );
}
