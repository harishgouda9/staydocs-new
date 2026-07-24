"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck } from "lucide-react";
import { CalendarCell } from "@/components/calendar/CalendarCell";
import { ActionPanel } from "@/components/calendar/ActionPanel";
import { GuestDayCard } from "@/components/calendar/GuestDayCard";
import { useHideFab } from "@/components/shell/FabVisibility";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { BookingQuickAddSheet } from "@/components/sheets/BookingQuickAddSheet";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useSetDayOverride } from "@/lib/hooks/useDayOverrides";
import {
  buildMonths,
  datesInRange,
  hasBookedOrBlocked,
  isContiguous,
  isSelectable,
  nightsByDate,
  resolveCellState,
} from "@/lib/calendar";
import type { ActiveBooking } from "@/lib/bookings";
import { addDays, formatDateIN, formatINR, todayIST } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS_SHOWN = 6;
/** 7 cells × 44px + 6 gaps × 6px — the grid width both rows align to. */
const GRID_W = "w-[344px]";

/**
 * Room calendar (C2) — a scrollable month grid (44×72 cells, 6px gaps) with a
 * sticky weekday strip. Tap a day or drag across a range, then block/unblock or
 * price it in the ActionPanel. Optimistic via React Query; demo mode writes
 * sessionStorage. A blocked date flows straight into availability, so Quick Add
 * stops offering the room.
 */
export function RoomCalendar({ roomId }: { roomId: string }) {
  const { data, isLoading } = useBookingsData();
  const setOverride = useSetDayOverride();
  const [today] = useState(todayIST);

  const [bookingSheetOpen, setBookingSheetOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<{ roomId: string; checkIn: string; checkOut: string } | null>(null);

  // The booked date the owner tapped — opens the guest card (read-only peek).
  const [guestPeek, setGuestPeek] = useState<{ booking: ActiveBooking; date: string } | null>(null);

  const room = data?.rooms.find((r) => r.id === roomId);

  const { nights, blockedSet, priceMap, noteMap } = useMemo(() => {
    const roomBookings = (data?.bookings ?? []).filter((b) => b.room_id === roomId);
    const roomOverrides = (data?.overrides ?? []).filter((o) => o.room_id === roomId);
    return {
      nights: nightsByDate<ActiveBooking>(roomBookings),
      blockedSet: new Set(roomOverrides.filter((o) => o.is_blocked).map((o) => o.date)),
      priceMap: new Map(
        roomOverrides.filter((o) => o.price_override != null).map((o) => [o.date, o.price_override as number]),
      ),
      noteMap: new Map(roomOverrides.filter((o) => o.note != null && o.note.trim() !== "").map((o) => [o.date, o.note as string])),
    };
  }, [data, roomId]);

  const months = useMemo(() => buildMonths(`${today.slice(0, 7)}-01`, MONTHS_SHOWN), [today]);

  // ── Selection: a Set of dates — tap toggles one in/out, drag adds a
  //    contiguous run, and the two combine (drag a range, then tap to add or
  //    remove scattered dates). 03-APP-FLOW C2 / 04-UIUX-BRIEF §6B.
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const selectionRef = useRef(selection);
  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  const baseRef = useRef<Set<string>>(new Set()); // selection snapshot at gesture start
  const anchorRef = useRef<string | null>(null);
  const draggingRef = useRef(false);
  const crossedRef = useRef(false);

  const canSelect = useCallback(
    (date: string) => isSelectable(date, today, nights.get(date) ?? null),
    [today, nights],
  );

  /** Toggle one date in/out of the set (keyboard + the resolved tap). */
  const toggleDate = useCallback(
    (date: string) => {
      if (!canSelect(date)) return;
      setSelection((prev) => {
        const next = new Set(prev);
        if (next.has(date)) next.delete(date);
        else next.add(date);
        return next;
      });
    },
    [canSelect],
  );

  const beginAt = useCallback(
    (date: string) => {
      if (!canSelect(date)) return;
      baseRef.current = new Set(selectionRef.current); // snapshot before this gesture
      anchorRef.current = date;
      draggingRef.current = true;
      crossedRef.current = false;
      // Preview the anchor added; a tap landing on an already-selected date
      // resolves to a remove on pointer-up (endGesture).
      setSelection(() => {
        const next = new Set(baseRef.current);
        next.add(date);
        return next;
      });
    },
    [canSelect],
  );

  const extendTo = useCallback(
    (date: string) => {
      if (!draggingRef.current || !anchorRef.current) return;
      // Threshold: cross at least one other cell to count as a drag, else it
      // stays a tap (resolved in endGesture).
      if (!crossedRef.current) {
        if (date !== anchorRef.current) crossedRef.current = true;
        else return;
      }
      const run = datesInRange(anchorRef.current, date).filter(canSelect);
      setSelection(() => {
        const next = new Set(baseRef.current);
        for (const d of run) next.add(d);
        return next;
      });
    },
    [canSelect],
  );

  // A released gesture that never crossed a cell is a TAP → toggle the anchor
  // against the pre-gesture set (so tapping a selected date removes it).
  const endGesture = useCallback(() => {
    if (draggingRef.current && !crossedRef.current && anchorRef.current) {
      const anchor = anchorRef.current;
      setSelection(() => {
        const next = new Set(baseRef.current);
        if (next.has(anchor)) next.delete(anchor);
        else next.add(anchor);
        return next;
      });
    }
    draggingRef.current = false;
    crossedRef.current = false;
    anchorRef.current = null;
  }, []);

  // A browser-cancelled pointer (the grid committed to a vertical scroll, so the
  // OS fires pointercancel instead of pointerup) aborts the gesture: revert any
  // in-progress preview to the pre-gesture selection and reset the refs. Without
  // this, draggingRef stays stuck true and every later scroll calls extendTo and
  // scrambles the selection — so on touch, tapping a second date never sticks.
  const cancelGesture = useCallback(() => {
    if (draggingRef.current) setSelection(new Set(baseRef.current));
    draggingRef.current = false;
    crossedRef.current = false;
    anchorRef.current = null;
  }, []);

  const clearSelection = useCallback(() => {
    draggingRef.current = false;
    crossedRef.current = false;
    anchorRef.current = null;
    baseRef.current = new Set();
    setSelection(new Set());
  }, []);

  // End any gesture on pointer release anywhere; abort on pointercancel (scroll);
  // clear on Escape.
  useEffect(() => {
    const onUp = () => endGesture();
    const onCancel = () => cancelGesture();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clearSelection();
    };
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
    };
  }, [endGesture, cancelGesture, clearSelection]);

  // Touch fallback: pointerenter doesn't fire mid-drag on touch, so read the
  // cell under the finger from the move coordinates.
  const onGridPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-date]");
      const date = el?.getAttribute("data-date");
      if (date) extendTo(date);
    },
    [extendTo],
  );

  const selectedDates = useMemo(() => Array.from(selection).sort(), [selection]);
  const panelOpen = selectedDates.length > 0;
  // The property this panel writes to, latched when it opened (docs/12 P3).
  const capturedPropertyId = useCapturedPropertyId();
  useHideFab(panelOpen || guestPeek != null);

  const allBlocked = panelOpen && selectedDates.every((d) => blockedSet.has(d));

  // "Book these dates" needs ONE continuous stretch of FREE nights — a booking
  // can't span a gap or an occupied night. Block / note / price work on any set.
  const contiguous = isContiguous(selectedDates);
  const canBook = panelOpen && contiguous && !hasBookedOrBlocked(selectedDates, nights, blockedSet);

  const currentPrice = useMemo(() => sharedPrice(selectedDates, priceMap), [selectedDates, priceMap]);

  const apply = (fields: { isBlocked?: boolean; priceOverride?: number | null; note?: string | null }) => {
    if (selectedDates.length === 0) return;
    setOverride.mutate({ propertyId: capturedPropertyId as string, roomId, dates: selectedDates, ...fields });
  };

  const onBook = () => {
    const first = selectedDates[0];
    const last = selectedDates[selectedDates.length - 1];
    setBookingPrefill({ roomId, checkIn: first, checkOut: addDays(last, 1) });
    setBookingSheetOpen(true);
  };

  const onAddNote = (note: string) => {
    apply({ note });
  };

  if (isLoading) return <CalendarSkeleton />;
  if (!room) return <NotFound />;

  return (
    <main className="pb-8">
      <div className="sticky top-0 z-20 bg-canvas px-6 pb-2 pt-6">
        <div className="flex items-center gap-2">
          <Link
            href="/calendar"
            aria-label="Back to calendars"
            className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <ArrowLeft size={20} strokeWidth={1.75} />
          </Link>
          <div>
            <h1 className="text-[18px] font-semibold text-ink">{room.name}</h1>
            <p className="text-[12px] text-ink-3">Tap or drag to pick dates — book, block, price, or note them.</p>
          </div>
        </div>

        <div className={`mx-auto mt-3 grid grid-cols-7 ${GRID_W}`}>
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="text-center text-[11px] font-medium text-ink-3">
              {d}
            </span>
          ))}
        </div>
      </div>

      <div
        className={`mx-auto ${GRID_W} touch-pan-y`}
        onPointerMove={onGridPointerMove}
        role="grid"
        aria-label={`${room.name} calendar`}
      >
        {months.map((month) => (
          <section key={month.key} className="mt-4">
            <h2 className="mb-2 text-[13px] font-medium text-ink-2">{month.label}</h2>
            <div className="grid grid-cols-7 justify-items-center gap-1.5">
              {month.cells.map((date, i) => {
                if (!date) return <CalendarCell key={`s-${i}`} state="spacer" />;
                const booking = nights.get(date) ?? null;
                const selected = selection.has(date);
                const state = resolveCellState({
                  date,
                  today,
                  booking,
                  blocked: blockedSet.has(date),
                  selected,
                  multi: selection.size > 1,
                });
                const price = priceMap.get(date) ?? room.default_price;
                // A booked night opens the guest card; a free night feeds selection.
                return (
                  <CalendarCell
                    key={date}
                    state={state}
                    day={Number(date.slice(8, 10))}
                    dataDate={date}
                    anchorId={date === today ? "cal-today" : undefined}
                    selectable={canSelect(date)}
                    source={booking?.source}
                    guestInitial={booking ? booking.guest_name.charAt(0).toUpperCase() : undefined}
                    price={state === "available" ? formatINR(price, true) : undefined}
                    hasNote={noteMap.get(date) != null}
                    ariaLabel={
                      booking
                        ? `${formatDateIN(date)} — ${booking.guest_name}`
                        : `${formatDateIN(date)} ${state}`
                    }
                    onActivate={booking ? () => setGuestPeek({ booking, date }) : undefined}
                    onPointerDown={
                      booking
                        ? undefined
                        : (e) => {
                            e.preventDefault();
                            beginAt(date);
                          }
                    }
                    onPointerEnter={booking ? undefined : () => extendTo(date)}
                    onKeyDown={
                      booking
                        ? undefined
                        : (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleDate(date);
                            }
                          }
                    }
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {!panelOpen && (
        <button
          type="button"
          onClick={() => document.getElementById("cal-today")?.scrollIntoView({ behavior: "smooth", block: "center" })}
          className="fixed bottom-[104px] right-4 z-30 mx-auto flex items-center gap-1.5 rounded-pill bg-ink px-3.5 py-2.5 text-[13px] font-medium text-surface shadow-[0_6px_20px_rgba(31,29,27,0.28)] active:scale-95"
        >
          <CalendarCheck size={16} strokeWidth={1.75} />
          Today
        </button>
      )}

      {panelOpen && room && (
        <ActionPanel
          dates={selectedDates}
          allBlocked={allBlocked}
          canBook={canBook}
          contiguous={contiguous}
          currentPrice={currentPrice}
          defaultPrice={room.default_price}
          pending={setOverride.isPending}
          onBook={onBook}
          onToggleBlock={() => apply({ isBlocked: !allBlocked })}
          onSavePrice={(price) => apply({ priceOverride: price })}
          onAddNote={(note) => onAddNote(note)}
          onClose={clearSelection}
        />
      )}

      {bookingSheetOpen && bookingPrefill && (
        <BookingQuickAddSheet
          open={bookingSheetOpen}
          onClose={() => setBookingSheetOpen(false)}
          roomId={bookingPrefill.roomId}
          checkIn={bookingPrefill.checkIn}
          checkOut={bookingPrefill.checkOut}
        />
      )}

      {guestPeek && (
        <GuestDayCard booking={guestPeek.booking} date={guestPeek.date} onClose={() => setGuestPeek(null)} />
      )}
    </main>
  );
}

/** The price shared by every selected date, or null if mixed/unset. */
function sharedPrice(dates: string[], priceMap: Map<string, number>): number | null {
  if (dates.length === 0) return null;
  const first = priceMap.get(dates[0]) ?? null;
  return dates.every((d) => (priceMap.get(d) ?? null) === first) ? first : null;
}

function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-4 px-6 py-10 text-center">
      <p className="text-[15px] font-medium text-ink">We couldn&apos;t find that room.</p>
      <Link href="/calendar" className="text-[14px] font-medium text-sage">
        Back to calendars
      </Link>
    </main>
  );
}

function CalendarSkeleton() {
  return (
    <main className="px-6 py-7" aria-busy="true">
      <div className="h-5 w-32 animate-pulse rounded-pill bg-surface-muted" />
      <div className={`mx-auto mt-6 ${GRID_W}`}>
        <div className="h-4 w-24 animate-pulse rounded-pill bg-surface-muted" />
        <div className="mt-2 grid grid-cols-7 justify-items-center gap-1.5">
          {Array.from({ length: 35 }, (_, i) => (
            <div key={i} className="h-[72px] w-[44px] animate-pulse rounded-cell bg-surface-muted" />
          ))}
        </div>
      </div>
    </main>
  );
}
