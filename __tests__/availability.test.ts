import { describe, it, expect } from "vitest";
import {
  findConflicts,
  getAvailableRooms,
  isExclusionViolation,
  isUniqueViolation,
  rangesOverlap,
  type BookingLike,
} from "@/lib/availability";
import { bookingInputSchema, conflictResult } from "@/lib/bookings";

const UUID = "11111111-1111-4111-8111-111111111111";

const b = (
  id: string,
  room: string,
  guest: string,
  ci: string,
  co: string,
  status: BookingLike["status"] = "confirmed",
): BookingLike => ({ id, room_id: room, guest_name: guest, check_in: ci, check_out: co, status });

// ── overlap math (half-open [check_in, check_out)) ───────────────────────────
describe("rangesOverlap — half-open overlap rule", () => {
  it("overlaps when ranges intersect", () => {
    expect(rangesOverlap("2026-06-12", "2026-06-14", "2026-06-13", "2026-06-15")).toBe(true);
  });
  it("does NOT overlap adjacent ranges (checkout == next checkin)", () => {
    expect(rangesOverlap("2026-06-12", "2026-06-14", "2026-06-14", "2026-06-16")).toBe(false);
  });
  it("overlaps identical ranges", () => {
    expect(rangesOverlap("2026-06-12", "2026-06-14", "2026-06-12", "2026-06-14")).toBe(true);
  });
  it("overlaps a fully contained range", () => {
    expect(rangesOverlap("2026-06-12", "2026-06-20", "2026-06-14", "2026-06-15")).toBe(true);
  });
  it("does not overlap disjoint ranges", () => {
    expect(rangesOverlap("2026-06-12", "2026-06-14", "2026-06-20", "2026-06-22")).toBe(false);
  });
});

// ── findConflicts ─────────────────────────────────────────────────────────────
describe("findConflicts", () => {
  const bookings = [
    b("1", "room-a", "Anita", "2026-06-12", "2026-06-15"),
    b("2", "room-a", "Old", "2026-06-01", "2026-06-03"),
    b("3", "room-b", "Other", "2026-06-12", "2026-06-15"),
    b("4", "room-a", "Cancelled", "2026-06-13", "2026-06-16", "cancelled"),
  ];

  it("finds the overlapping non-cancelled booking in the same room", () => {
    expect(findConflicts(bookings, "room-a", "2026-06-14", "2026-06-16").map((x) => x.id)).toEqual(["1"]);
  });
  it("ignores cancelled bookings", () => {
    expect(findConflicts(bookings, "room-a", "2026-06-15", "2026-06-17")).toHaveLength(0);
  });
  it("ignores other rooms", () => {
    expect(findConflicts(bookings, "room-c", "2026-06-12", "2026-06-15")).toHaveLength(0);
  });
  it("excludes the booking being edited (no self-conflict)", () => {
    expect(findConflicts(bookings, "room-a", "2026-06-12", "2026-06-15", "1")).toHaveLength(0);
  });
  it("treats an adjacent stay as free", () => {
    expect(findConflicts(bookings, "room-a", "2026-06-15", "2026-06-18")).toHaveLength(0);
  });
});

// ── available-rooms filter ────────────────────────────────────────────────────
describe("getAvailableRooms — excludes booked rooms", () => {
  const rooms = [
    { id: "room-a", name: "A" },
    { id: "room-b", name: "B" },
    { id: "room-c", name: "C" },
  ];
  const bookings = [
    b("1", "room-a", "X", "2026-06-12", "2026-06-15"),
    b("2", "room-b", "Y", "2026-06-10", "2026-06-13"),
  ];

  it("returns only rooms free for the chosen dates", () => {
    const free = getAvailableRooms(rooms, bookings, "2026-06-12", "2026-06-14");
    expect(free.map((r) => r.id)).toEqual(["room-c"]);
  });
  it("includes a room once its dates clear (adjacent is free)", () => {
    const free = getAvailableRooms(rooms, bookings, "2026-06-15", "2026-06-17");
    expect(free.map((r) => r.id).sort()).toEqual(["room-a", "room-b", "room-c"]);
  });
});

// ── walk-in add with only required fields (the F1 hero) ──────────────────────
describe("bookingInputSchema — minimal walk-in", () => {
  it("accepts guest + room + dates + source only", () => {
    const parsed = bookingInputSchema.safeParse({
      propertyId: "p1",
      roomId: UUID,
      guestName: "Asha",
      checkIn: "2026-06-12",
      checkOut: "2026-06-13",
      source: "walk_in",
    });
    expect(parsed.success).toBe(true);
  });
  it("rejects check-out on or before check-in", () => {
    const parsed = bookingInputSchema.safeParse({
      propertyId: "p1",
      roomId: UUID,
      guestName: "Asha",
      checkIn: "2026-06-14",
      checkOut: "2026-06-12",
      source: "walk_in",
    });
    expect(parsed.success).toBe(false);
  });
  it("rejects an empty guest name", () => {
    const parsed = bookingInputSchema.safeParse({
      roomId: UUID,
      guestName: "   ",
      checkIn: "2026-06-12",
      checkOut: "2026-06-13",
      source: "walk_in",
    });
    expect(parsed.success).toBe(false);
  });
});

// ── server / DB rejection decisions ──────────────────────────────────────────
describe("conflictResult — the server's overlap rejection", () => {
  it("builds a ConflictError naming the blocking guest + dates", () => {
    const r = conflictResult(b("99", "room-a", "Anita Desai", "2026-06-12", "2026-06-15"));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.kind).toBe("ConflictError");
      expect(r.friendly).toContain("Anita Desai");
      expect(r.conflict?.bookingId).toBe("99");
    }
  });
});

describe("Layer 3 — exclusion-constraint classification", () => {
  it("recognises 23P01 (no_double_booking) as the exclusion violation", () => {
    expect(isExclusionViolation({ code: "23P01" })).toBe(true);
  });
  it("does not mistake other errors for an overlap", () => {
    expect(isExclusionViolation({ code: "23505" })).toBe(false);
    expect(isExclusionViolation(new Error("network"))).toBe(false);
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
  });
});
