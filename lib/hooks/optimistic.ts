/**
 * Pure cache transforms for optimistic booking writes (02-TRD §3 optimistic
 * rule: "show the booking immediately on save, but if Layer 2/3 rejects, roll
 * back the optimistic row"). Kept pure so the rollback is unit-tested without
 * React — see __tests__/optimistic.test.ts.
 */
import type {
  ActiveBooking,
  BookingInput,
  BookingsData,
  DayOverride,
  OverrideInput,
  RoomRow,
} from "@/lib/bookings";

export function cryptoId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Build the optimistic row from form input. Its id IS the client_id we send, so
 * the server's idempotent replay lines up. `_pending` marks an online save in
 * flight; `pendingSync` (set when offline, F8) instead marks it saved-on-device
 * and queued for replay — the two render differently ("Saving…" vs "Saved offline").
 */
export function makeOptimisticBooking(
  input: BookingInput,
  rooms: readonly RoomRow[],
  opts?: { pendingSync?: boolean },
): ActiveBooking {
  const id = input.clientId ?? cryptoId();
  const room = rooms.find((r) => r.id === input.roomId);
  const pendingSync = opts?.pendingSync ?? false;
  return {
    id,
    client_id: id,
    room_id: input.roomId,
    room_name: room?.name ?? "",
    guest_name: input.guestName,
    guest_phone: input.guestPhone || null,
    total_guests: input.totalGuests ?? null,
    check_in: input.checkIn,
    check_out: input.checkOut,
    total_amount: input.totalAmount ?? null,
    paid_amount: input.paidAmount ?? null,
    source: input.source,
    notes: input.notes?.trim() || null,
    status: "confirmed",
    _pending: !pendingSync,
    _pendingSync: pendingSync || undefined,
  };
}

/** Append an optimistic booking (sorted by check-in to match the server order). */
export function addOptimistic(data: BookingsData, booking: ActiveBooking): BookingsData {
  const bookings = [...data.bookings, booking].sort((a, b) => a.check_in.localeCompare(b.check_in));
  return { ...data, bookings };
}

/** Remove a booking by id — the rollback after a rejected save. */
export function removeBooking(data: BookingsData, id: string): BookingsData {
  return { ...data, bookings: data.bookings.filter((b) => b.id !== id) };
}

/**
 * Apply a block/price override to the cache optimistically (02-TRD §3 rule):
 * the calendar updates on tap; a rejected save rolls back to the snapshot. Pure
 * (no React) and immutable, so it's unit-tested and never mutates the previous
 * cache. Mirrors the server/demo semantics: a fully-cleared (room,date) row is
 * dropped.
 */
export function applyOverrideOptimistic(data: BookingsData, input: OverrideInput): BookingsData {
  const dates = new Set(input.dates);
  const next: DayOverride[] = data.overrides
    .filter((o) => !(o.room_id === input.roomId && dates.has(o.date)))
    .map((o) => ({ ...o }));

  for (const date of input.dates) {
    const prev = data.overrides.find((o) => o.room_id === input.roomId && o.date === date);

    const is_blocked = input.isBlocked !== undefined ? input.isBlocked : (prev?.is_blocked ?? false);
    const price_override =
      input.priceOverride !== undefined ? input.priceOverride : (prev?.price_override ?? null);

    // Note is independent. Undefined => keep as-is. null/empty => clear.
    const note =
      input.note !== undefined
        ? input.note === null || String(input.note).trim() === ""
          ? null
          : String(input.note).trim()
        : (prev?.note ?? null);

    // Fully cleared (no block, no price, no note) => drop it.
    if (!is_blocked && price_override == null && note == null) continue;

    next.push({
      id: prev?.id ?? cryptoId(),
      room_id: input.roomId,
      date,
      is_blocked,
      price_override,
      note,
    });
  }

  return { ...data, overrides: next };
}
