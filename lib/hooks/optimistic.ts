/**
 * Pure cache transforms for optimistic booking writes (02-TRD §3 optimistic
 * rule: "show the booking immediately on save, but if Layer 2/3 rejects, roll
 * back the optimistic row"). Kept pure so the rollback is unit-tested without
 * React — see __tests__/optimistic.test.ts.
 */
import type { ActiveBooking, BookingInput, BookingsData, RoomRow } from "@/lib/bookings";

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
 * the server's idempotent replay lines up. `_pending` marks it as not-yet-saved.
 */
export function makeOptimisticBooking(input: BookingInput, rooms: readonly RoomRow[]): ActiveBooking {
  const id = input.clientId ?? cryptoId();
  const room = rooms.find((r) => r.id === input.roomId);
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
    status: "confirmed",
    _pending: true,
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
