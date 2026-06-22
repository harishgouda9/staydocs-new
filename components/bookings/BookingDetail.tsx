"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, ChevronLeft, Pencil, Share2, StickyNote } from "lucide-react";
import { useAllBookings } from "@/lib/hooks/useAllBookings";
import { useCancelBooking, useMarkPaid } from "@/lib/hooks/useBookingMutations";
import type { ActiveBooking } from "@/lib/bookings";
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import { cn, formatDateIN, formatINR, nightsBetween } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

const SOURCE_LABEL: Record<BookingSource, string> = {
  walk_in: "Walk-in",
  call: "Call",
  direct: "Direct",
  airbnb: "Airbnb",
  booking: "Booking.com",
  agoda: "Agoda",
  mmt: "MakeMyTrip",
};

const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

const STATUS_PILL: Record<BookingStatus, { wrap: string; dot: string; label: string }> = {
  confirmed: { wrap: "bg-sage-bg text-sage", dot: "bg-sage", label: "Confirmed" },
  pending: { wrap: "bg-amber-tint text-amber", dot: "bg-amber", label: "Pending" },
  cancelled: { wrap: "bg-brick-tint text-brick", dot: "bg-brick", label: "Cancelled" },
};

export function BookingDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data, isLoading } = useAllBookings();
  const markPaid = useMarkPaid();
  const cancel = useCancelBooking();
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  const booking = data?.bookings.find((b) => b.id === id) ?? null;

  if (isLoading) return <Skeleton />;
  if (!booking) return <NotFound />;

  // Share via the Web Share sheet (PWA); fall back to copying a plain summary.
  const onShare = async () => {
    const text = shareSummary(booking);
    const nav =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> })
        : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title: "Booking", text });
      } catch {
        // share sheet dismissed — nothing to do
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — silently no-op
    }
  };

  const nights = nightsBetween(booking.check_in, booking.check_out);
  const total = booking.total_amount ?? 0;
  const paid = booking.paid_amount ?? 0;
  const balance = total - paid;
  const pill = STATUS_PILL[booking.status];
  const isCancelled = booking.status === "cancelled";

  return (
    <div className="mx-auto w-full max-w-[440px]">
      {/* Top bar */}
      <div className="sticky top-0 z-10 flex items-center gap-1 bg-canvas px-4 py-3 border-b border-hairline">
        <Link
          href="/bookings"
          aria-label="Back to bookings"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface-muted"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[17px] font-semibold text-ink">Booking detail</h1>
      </div>

      <div className="space-y-4 px-4 pb-nav pt-4">
        {/* Identity header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[22px] font-semibold text-ink leading-snug">{booking.guest_name}</p>
            {booking.guest_phone && (
              <p className="mt-0.5 text-[14px] text-ink-2">{booking.guest_phone}</p>
            )}
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1",
              "text-[13px] font-medium",
              pill.wrap,
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", pill.dot)} />
            {pill.label}
          </span>
        </div>

        {/* Stay card */}
        <section className="rounded-card border border-hairline bg-surface p-4 space-y-3">
          <p className="text-[12px] font-medium text-ink-3 tracking-widest uppercase">Stay</p>
          <DetailRow label="Room">
            <span className="flex items-center gap-1.5">
              <span
                className={cn("h-2 w-2 shrink-0 rounded-full", SOURCE_DOT[booking.source])}
                aria-hidden="true"
              />
              {booking.room_name}
            </span>
          </DetailRow>
          <DetailRow label="Dates">
            {formatDateIN(booking.check_in)} – {formatDateIN(booking.check_out)}
            {nights > 0 ? ` · ${nights} ${nights === 1 ? "night" : "nights"}` : null}
          </DetailRow>
          {booking.total_guests != null && (
            <DetailRow label="Guests">{booking.total_guests}</DetailRow>
          )}
          <DetailRow label="Source">{SOURCE_LABEL[booking.source]}</DetailRow>
        </section>

        {/* Payment card (only when total is recorded) */}
        {booking.total_amount != null && (
          <section className="rounded-card border border-hairline bg-surface p-4 space-y-3">
            <p className="text-[12px] font-medium text-ink-3 tracking-widest uppercase">Payment</p>
            <DetailRow label="Total">{formatINR(total)}</DetailRow>
            <DetailRow label="Paid">{formatINR(paid)}</DetailRow>
            {balance > 0 ? (
              <>
                <DetailRow label="Balance">
                  <span className="text-amber">{formatINR(balance)}</span>
                </DetailRow>
                {!isCancelled && (
                  <Button
                    variant="sage"
                    fullWidth
                    loading={markPaid.isPending}
                    onClick={() => markPaid.mutate(id)}
                  >
                    Mark balance paid
                  </Button>
                )}
              </>
            ) : (
              <DetailRow label="Balance">
                <span className="text-sage">Paid in full</span>
              </DetailRow>
            )}
          </section>
        )}

        {/* Note (only when one is recorded) — the same warm highlight the calendar
            guest card uses, so a note reads consistently wherever it appears. */}
        {booking.notes?.trim() && (
          <section className="rounded-card border border-amber-border bg-amber-tint p-4">
            <div className="flex items-center gap-1.5">
              <StickyNote size={14} strokeWidth={1.75} className="text-amber" aria-hidden />
              <span className="text-[11px] font-medium uppercase tracking-widest text-amber">Note</span>
            </div>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{booking.notes.trim()}</p>
          </section>
        )}

        {/* Action row — Edit / Share / Cancel (B2). Edit + Cancel drop once
            cancelled; Share stays so a past stay can still be passed on. */}
        {isCancelled ? (
          <ActionTile icon={Share2} label={copied ? "Copied" : "Share"} onClick={onShare} />
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <ActionTile
                icon={Pencil}
                label="Edit"
                onClick={() => router.push(`/bookings/${id}/edit`)}
              />
              <ActionTile icon={Share2} label={copied ? "Copied" : "Share"} onClick={onShare} />
              <ActionTile icon={Ban} label="Cancel" tone="brick" onClick={() => setConfirming(true)} />
            </div>

            {confirming && (
              <div className="rounded-card border border-brick-tint bg-brick-tint p-4 space-y-3">
                <p className="text-[14px] font-medium text-brick">Cancel this booking?</p>
                <p className="text-[13px] text-ink-2">
                  The booking will be marked cancelled. It will not be deleted.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="secondary" onClick={() => setConfirming(false)}>
                    Keep it
                  </Button>
                  <Button
                    variant="destructive"
                    loading={cancel.isPending}
                    onClick={() => cancel.mutate(id, { onSuccess: () => setConfirming(false) })}
                  >
                    Yes, cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A single icon+label action in the B2 action row. */
function ActionTile({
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
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 rounded-card border border-hairline bg-surface py-3",
        "text-[13px] font-medium transition-colors hover:bg-surface-muted active:bg-surface-muted",
        tone === "brick" ? "text-brick" : "text-ink",
      )}
    >
      <Icon size={20} strokeWidth={1.75} />
      {label}
    </button>
  );
}

/** Plain-text booking summary for the Web Share sheet / clipboard fallback. */
function shareSummary(b: ActiveBooking): string {
  const nights = nightsBetween(b.check_in, b.check_out);
  const lines = [
    `${b.guest_name} · ${b.room_name}`,
    `${formatDateIN(b.check_in, true)} – ${formatDateIN(b.check_out, true)}` +
      (nights > 0 ? ` · ${nights} ${nights === 1 ? "night" : "nights"}` : ""),
  ];
  if (b.total_amount != null) {
    const paid = b.paid_amount ?? 0;
    const balance = b.total_amount - paid;
    lines.push(
      `Total ${formatINR(b.total_amount)} · Paid ${formatINR(paid)}` +
        (balance > 0 ? ` · Balance ${formatINR(balance)}` : ""),
    );
  }
  if (b.guest_phone) lines.push(b.guest_phone);
  return lines.join("\n");
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="shrink-0 text-[13px] text-ink-2">{label}</span>
      <span className="text-right text-[14px] font-medium text-ink">{children}</span>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[440px] space-y-4 px-4 pt-16" aria-busy="true">
      <div className="h-7 w-2/3 animate-pulse rounded-pill bg-surface-muted" />
      {[1, 2].map((n) => (
        <div key={n} className="rounded-card border border-hairline bg-surface p-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-4 animate-pulse rounded-pill bg-surface-muted" />
          ))}
        </div>
      ))}
    </div>
  );
}

function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col items-center gap-4 px-4 pt-20">
      <p className="text-[16px] font-medium text-ink">Booking not found</p>
      <Link
        href="/bookings"
        className="text-[14px] text-ink-2 underline underline-offset-2"
      >
        Back to bookings
      </Link>
    </div>
  );
}
