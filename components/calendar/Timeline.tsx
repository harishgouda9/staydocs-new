"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarOff } from "lucide-react";
import { ActionPanel } from "@/components/calendar/ActionPanel";
import { TimelineGrid, type RoomBucket } from "@/components/calendar/TimelineGrid";
import { BookingQuickAddSheet } from "@/components/sheets/BookingQuickAddSheet";
import { useHideFab } from "@/components/shell/FabVisibility";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useSyncConflicts } from "@/lib/hooks/useSyncConflicts";
import { useSetDayOverride } from "@/lib/hooks/useDayOverrides";
import { datesInRange, hasBookedOrBlocked, isContiguous, isSelectable, nightsByDate } from "@/lib/calendar";
import type { ActiveBooking } from "@/lib/bookings";
import { addDays, todayIST } from "@/lib/utils";

/**
 * All-rooms timeline (C3) — the container. Wires the room/booking/override data
 * (real or demo) + open OTA conflicts into the virtualized TimelineGrid, and owns
 * the per-row tap/drag selection that opens the SAME Phase 4A ActionPanel scoped
 * to one room. "Book these dates" runs the Phase 3 conflict engine via QuickAdd.
 */
export function Timeline() {
  const { data, isLoading } = useBookingsData();
  const { data: conflicts } = useSyncConflicts();
  const setOverride = useSetDayOverride();
  const [today] = useState(todayIST);

  const [bookingSheetOpen, setBookingSheetOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<{ roomId: string; checkIn: string; checkOut: string } | null>(null);

  const rooms = useMemo(() => data?.rooms ?? [], [data?.rooms]);
  const bookings = useMemo(() => data?.bookings ?? [], [data?.bookings]);
  const overrides = useMemo(() => data?.overrides ?? [], [data?.overrides]);

  // Per-room buckets: bars come from `bookings`; blocked/price/note from overrides;
  // `nights` (booked date → booking) drives selectability + the Book gate.
  const byRoom = useMemo(() => {
    const m = new Map<string, { bucket: RoomBucket; nights: Map<string, ActiveBooking> }>();
    for (const room of rooms) {
      const rb = bookings.filter((b) => b.room_id === room.id);
      const ro = overrides.filter((o) => o.room_id === room.id);
      m.set(room.id, {
        bucket: {
          bookings: rb,
          blocked: new Set(ro.filter((o) => o.is_blocked).map((o) => o.date)),
          price: new Map(ro.filter((o) => o.price_override != null).map((o) => [o.date, o.price_override as number])),
          note: new Set(ro.filter((o) => o.note != null && o.note.trim() !== "").map((o) => o.date)),
        },
        nights: nightsByDate(rb),
      });
    }
    return m;
  }, [rooms, bookings, overrides]);

  const buckets = useMemo(() => {
    const m = new Map<string, RoomBucket>();
    byRoom.forEach((v, k) => m.set(k, v.bucket));
    return m;
  }, [byRoom]);

  // ── Per-room selection (mirrors C2's tap/drag, scoped to one room's row) ──
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [selectionRoom, setSelectionRoom] = useState<string | null>(null);
  const selectionRef = useRef(selection);
  const selectionRoomRef = useRef(selectionRoom);
  useEffect(() => void (selectionRef.current = selection), [selection]);
  useEffect(() => void (selectionRoomRef.current = selectionRoom), [selectionRoom]);

  const baseRef = useRef<Set<string>>(new Set());
  const anchorRoomRef = useRef<string | null>(null);
  const anchorDateRef = useRef<string | null>(null);
  const draggingRef = useRef(false);
  const crossedRef = useRef(false);

  const canSelectInRoom = useCallback(
    (roomId: string, date: string) => isSelectable(date, today, byRoom.get(roomId)?.nights.get(date) ?? null),
    [today, byRoom],
  );

  const onCellPointerDown = useCallback(
    (roomId: string, date: string, e: React.PointerEvent) => {
      e.preventDefault();
      if (!canSelectInRoom(roomId, date)) return;
      const roomChanged = roomId !== selectionRoomRef.current;
      baseRef.current = roomChanged ? new Set() : new Set(selectionRef.current);
      anchorRoomRef.current = roomId;
      anchorDateRef.current = date;
      draggingRef.current = true;
      crossedRef.current = false;
      setSelectionRoom(roomId);
      setSelection(() => {
        const next = new Set(baseRef.current);
        next.add(date);
        return next;
      });
    },
    [canSelectInRoom],
  );

  const extendTo = useCallback(
    (roomId: string, date: string) => {
      if (!draggingRef.current || anchorRoomRef.current == null || anchorDateRef.current == null) return;
      if (roomId !== anchorRoomRef.current) return; // a drag stays inside its room's row
      if (!crossedRef.current) {
        if (date !== anchorDateRef.current) crossedRef.current = true;
        else return;
      }
      const run = datesInRange(anchorDateRef.current, date).filter((d) => canSelectInRoom(roomId, d));
      setSelection(() => {
        const next = new Set(baseRef.current);
        for (const d of run) next.add(d);
        return next;
      });
    },
    [canSelectInRoom],
  );

  const endGesture = useCallback(() => {
    if (draggingRef.current && !crossedRef.current && anchorDateRef.current) {
      const anchor = anchorDateRef.current;
      setSelection(() => {
        const next = new Set(baseRef.current);
        if (next.has(anchor)) next.delete(anchor);
        else next.add(anchor);
        return next;
      });
    }
    draggingRef.current = false;
    crossedRef.current = false;
    anchorDateRef.current = null;
    anchorRoomRef.current = null;
  }, []);

  const cancelGesture = useCallback(() => {
    if (draggingRef.current) setSelection(new Set(baseRef.current));
    draggingRef.current = false;
    crossedRef.current = false;
    anchorDateRef.current = null;
    anchorRoomRef.current = null;
  }, []);

  const clearSelection = useCallback(() => {
    draggingRef.current = false;
    crossedRef.current = false;
    anchorDateRef.current = null;
    anchorRoomRef.current = null;
    baseRef.current = new Set();
    setSelection(new Set());
    setSelectionRoom(null);
  }, []);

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

  const onTrackPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-date]");
      const date = el?.getAttribute("data-date");
      const room = el?.getAttribute("data-room");
      if (date && room) extendTo(room, date);
    },
    [extendTo],
  );

  // ── Derived ActionPanel state for the selected room ──
  const selectedDates = useMemo(() => Array.from(selection).sort(), [selection]);
  const panelOpen = selectedDates.length > 0 && selectionRoom != null;
  // The property this panel writes to, latched when it opened (docs/12 P3).
  const capturedPropertyId = useCapturedPropertyId();
  useHideFab(panelOpen);

  const room = selectionRoom ? rooms.find((r) => r.id === selectionRoom) : undefined;
  const sel = selectionRoom ? byRoom.get(selectionRoom) : undefined;
  const blockedSet = sel?.bucket.blocked ?? EMPTY_SET;
  const priceMap = sel?.bucket.price ?? EMPTY_PRICE;
  const nights = sel?.nights ?? EMPTY_NIGHTS;

  const allBlocked = panelOpen && selectedDates.every((d) => blockedSet.has(d));
  const contiguous = isContiguous(selectedDates);
  const canBook = panelOpen && contiguous && !hasBookedOrBlocked(selectedDates, nights, blockedSet);
  const currentPrice = useMemo(() => sharedPrice(selectedDates, priceMap), [selectedDates, priceMap]);

  const apply = (fields: { isBlocked?: boolean; priceOverride?: number | null; note?: string | null }) => {
    if (!selectionRoom || selectedDates.length === 0) return;
    setOverride.mutate({
      propertyId: capturedPropertyId as string,
      roomId: selectionRoom,
      dates: selectedDates,
      ...fields,
    });
  };

  const onBook = () => {
    if (!selectionRoom) return;
    const first = selectedDates[0];
    const last = selectedDates[selectedDates.length - 1];
    setBookingPrefill({ roomId: selectionRoom, checkIn: first, checkOut: addDays(last, 1) });
    setBookingSheetOpen(true);
  };

  if (isLoading) return <TimelineSkeleton />;
  if (rooms.length === 0) return <TimelineEmpty />;

  return (
    <>
      <TimelineGrid
        rooms={rooms}
        buckets={buckets}
        conflicts={conflicts ?? []}
        today={today}
        selectionRoom={selectionRoom}
        selection={selection}
        isSelectableCell={canSelectInRoom}
        onCellPointerDown={onCellPointerDown}
        onCellPointerEnter={extendTo}
        onTrackPointerMove={onTrackPointerMove}
      />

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
          onAddNote={(note) => apply({ note })}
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
    </>
  );
}

const EMPTY_SET: Set<string> = new Set();
const EMPTY_PRICE: Map<string, number> = new Map();
const EMPTY_NIGHTS: Map<string, ActiveBooking> = new Map();

/** The price shared by every selected date, or null if mixed/unset. */
function sharedPrice(dates: string[], priceMap: Map<string, number>): number | null {
  if (dates.length === 0) return null;
  const first = priceMap.get(dates[0]) ?? null;
  return dates.every((d) => (priceMap.get(d) ?? null) === first) ? first : null;
}

function TimelineEmpty() {
  return (
    <div className="mx-6 mt-6 rounded-card border border-hairline bg-surface px-5 py-10 text-center">
      <CalendarOff size={26} strokeWidth={1.75} className="mx-auto text-ink-3" />
      <p className="mt-3 text-[15px] font-medium text-ink">No rooms yet</p>
      <p className="mt-1 text-[13px] text-ink-2">Add a room in settings to see the timeline.</p>
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div className="px-6 py-6" aria-busy="true">
      <div className="h-5 w-40 animate-pulse rounded-pill bg-surface-muted" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[48px] animate-pulse rounded-card bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
