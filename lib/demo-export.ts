/**
 * Demo → account export (03-APP-FLOW Flow E). Turns the bookings an owner built
 * during the demo into create-inputs for their NEW account. Pure + no I/O so the
 * room-mapping is unit-tested in isolation; the actual writes go through the real
 * `createBooking` server action (RLS + conflict + free-cap checks all apply), so
 * a clashing or over-cap row is safely skipped, never forced.
 *
 * Room mapping: the demo's rooms don't exist in the new account, so each demo
 * room is mapped — by first-seen order — onto the owner's real rooms (sorted by
 * name), wrapping if they have fewer. Dates/guest/amounts/notes carry over as-is.
 */
import type { ActiveBooking, BookingInput, RoomRow } from "@/lib/bookings";

export function buildDemoImportInputs(
  demoBookings: readonly ActiveBooking[],
  realRooms: readonly RoomRow[],
  /** The property the demo bookings are imported INTO (docs/12 P3). */
  propertyId: string,
): BookingInput[] {
  if (realRooms.length === 0 || demoBookings.length === 0) return [];

  const sortedReal = [...realRooms].sort((a, b) => a.name.localeCompare(b.name));

  // Demo rooms in the order they first appear, mapped onto real rooms by position.
  const demoRoomOrder: string[] = [];
  for (const b of demoBookings) {
    if (!demoRoomOrder.includes(b.room_id)) demoRoomOrder.push(b.room_id);
  }
  const roomMap = new Map<string, string>();
  demoRoomOrder.forEach((demoRoomId, i) => {
    roomMap.set(demoRoomId, sortedReal[i % sortedReal.length].id);
  });

  return demoBookings.map((b) => ({
    propertyId,
    roomId: roomMap.get(b.room_id) ?? sortedReal[0].id,
    guestName: b.guest_name,
    checkIn: b.check_in,
    checkOut: b.check_out,
    guestPhone: b.guest_phone ?? undefined,
    totalGuests: b.total_guests ?? undefined,
    totalAmount: b.total_amount ?? undefined,
    paidAmount: b.paid_amount ?? undefined,
    source: b.source,
    notes: b.notes ?? undefined,
  }));
}
