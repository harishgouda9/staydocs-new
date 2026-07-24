import { describe, it, expect } from "vitest";
import { addOptimistic, makeOptimisticBooking, removeBooking } from "@/lib/hooks/optimistic";
import type { ActiveBooking, BookingInput, BookingsData } from "@/lib/bookings";

const existing: ActiveBooking = {
  id: "e1",
  client_id: null,
  room_id: "r1",
  room_name: "Sea View",
  guest_name: "Old Guest",
  guest_phone: null,
  total_guests: null,
  check_in: "2026-06-10",
  check_out: "2026-06-12",
  total_amount: null,
  paid_amount: null,
  source: "walk_in",
  status: "confirmed",
};

const baseData = (): BookingsData => ({
  rooms: [{ id: "r1", name: "Sea View", capacity: 2, default_price: 2000 }],
  bookings: [{ ...existing }],
  overrides: [],
});

const input = (over?: Partial<BookingInput>): BookingInput => ({
  propertyId: "p1",
  clientId: "client-1",
  roomId: "r1",
  guestName: "Asha",
  checkIn: "2026-06-14",
  checkOut: "2026-06-16",
  source: "walk_in",
  ...over,
});

describe("optimistic create + rollback (02-TRD §3 optimistic rule)", () => {
  it("appends a pending optimistic booking", () => {
    const data = baseData();
    const next = addOptimistic(data, makeOptimisticBooking(input(), data.rooms));
    expect(next.bookings).toHaveLength(2);
    expect(next.bookings.some((b) => b._pending && b.guest_name === "Asha")).toBe(true);
  });

  it("rolls back to the exact previous list when the save is rejected", () => {
    const previous = baseData();
    const optimistic = makeOptimisticBooking(input(), previous.rooms);
    const withOptimistic = addOptimistic(previous, optimistic);

    // onError restores the snapshot — equivalently, remove the optimistic row.
    const rolledBack = removeBooking(withOptimistic, optimistic.id);
    expect(rolledBack.bookings.map((b) => b.id)).toEqual(previous.bookings.map((b) => b.id));
  });

  it("never mutates the previous snapshot (so rollback is safe)", () => {
    const data = baseData();
    const before = data.bookings.length;
    addOptimistic(data, makeOptimisticBooking(input(), data.rooms));
    expect(data.bookings).toHaveLength(before);
  });

  it("uses the client_id as the row id for idempotent replay", () => {
    const optimistic = makeOptimisticBooking(input({ clientId: "abc-123" }), baseData().rooms);
    expect(optimistic.id).toBe("abc-123");
    expect(optimistic.client_id).toBe("abc-123");
  });

  it("carries the room name from the rooms cache onto the optimistic row", () => {
    const optimistic = makeOptimisticBooking(input(), baseData().rooms);
    expect(optimistic.room_name).toBe("Sea View");
  });
});
