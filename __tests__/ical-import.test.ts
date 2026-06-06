import { describe, it, expect } from "vitest";
import {
  planImport,
  reservationKey,
  type ExistingBooking,
  type ParsedEvent,
} from "@/lib/ical/import";
import { buildRoomMapping, parseRoomMapping, syncedAgo, type RoomMapping } from "@/lib/ical/channels";

const ev = (uid: string, checkIn: string, checkOut: string, summary = "Reserved"): ParsedEvent => ({
  uid,
  checkIn,
  checkOut,
  summary,
});

const existing = (
  id: string,
  room_id: string,
  check_in: string,
  check_out: string,
  key: string | null = null,
): ExistingBooking => ({
  id,
  room_id,
  check_in,
  check_out,
  status: "confirmed",
  channel_reservation_id: key,
});

const ROOM: RoomMapping = { mode: "room", roomIds: ["r1"] };
const TYPE: RoomMapping = { mode: "room_type", roomIds: ["r1", "r2"] };

describe("import planner — overlap is captured, never dropped (the tester gate)", () => {
  it("turns an overlapping incoming booking into a conflict with the blocker id", () => {
    const blocker = existing("existing-1", "r1", "2026-06-12", "2026-06-15");
    const plan = planImport([ev("AIR-1", "2026-06-13", "2026-06-16")], [blocker], ROOM, "airbnb");

    expect(plan.inserts).toHaveLength(0);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0]).toMatchObject({
      action: "conflict",
      uid: "AIR-1",
      conflictingBookingId: "existing-1",
    });
  });

  it("inserts a clean, non-overlapping booking tagged with the channel key", () => {
    const plan = planImport([ev("AIR-2", "2026-07-01", "2026-07-03")], [], ROOM, "airbnb");
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0]).toMatchObject({ action: "insert", roomId: "r1", key: "airbnb:AIR-2" });
  });
});

describe("import planner — idempotent re-sync", () => {
  it("skips an event already imported with the same dates (no duplicate insert)", () => {
    const key = reservationKey("airbnb", "AIR-3");
    const already = existing("imported-1", "r1", "2026-08-10", "2026-08-12", key);
    const plan = planImport([ev("AIR-3", "2026-08-10", "2026-08-12")], [already], ROOM, "airbnb");

    expect(plan.inserts).toHaveLength(0);
    expect(plan.skips).toHaveLength(1);
    expect(plan.skips[0]).toMatchObject({ action: "skip", existingBookingId: "imported-1" });
  });

  it("updates in place when an imported event's dates move", () => {
    const key = reservationKey("booking", "BKG-1");
    const already = existing("imported-2", "r1", "2026-08-10", "2026-08-12", key);
    const plan = planImport([ev("BKG-1", "2026-08-11", "2026-08-13")], [already], ROOM, "booking");

    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0]).toMatchObject({ action: "update", existingBookingId: "imported-2" });
  });
});

describe("import planner — room-type distribution", () => {
  it("places an incoming reservation in a FREE room of the set instead of conflicting", () => {
    // r1 is booked those dates; r2 is free → the import should land in r2.
    const r1Booked = existing("house-1", "r1", "2026-06-12", "2026-06-14");
    const plan = planImport([ev("AIR-9", "2026-06-12", "2026-06-14")], [r1Booked], TYPE, "airbnb");

    expect(plan.conflicts).toHaveLength(0);
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0].roomId).toBe("r2");
  });

  it("conflicts only when EVERY room in the type is full", () => {
    const r1Booked = existing("house-1", "r1", "2026-06-12", "2026-06-14");
    const r2Booked = existing("house-2", "r2", "2026-06-12", "2026-06-14");
    const plan = planImport([ev("AIR-9", "2026-06-12", "2026-06-14")], [r1Booked, r2Booked], TYPE, "airbnb");

    expect(plan.inserts).toHaveLength(0);
    expect(plan.conflicts).toHaveLength(1);
  });

  it("distributes two same-day arrivals across the two rooms", () => {
    const plan = planImport(
      [ev("A", "2026-06-12", "2026-06-14"), ev("B", "2026-06-12", "2026-06-14")],
      [],
      TYPE,
      "airbnb",
    );
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.inserts).toHaveLength(2);
    expect(new Set(plan.inserts.map((i) => i.roomId))).toEqual(new Set(["r1", "r2"]));
  });
});

describe("channel helpers", () => {
  it("round-trips a room_mapping and forces single-room to 'room' mode", () => {
    expect(parseRoomMapping(buildRoomMapping("room_type", ["only"]))).toEqual({ mode: "room", roomIds: ["only"] });
    expect(parseRoomMapping(buildRoomMapping("room_type", ["a", "b"]))).toEqual({
      mode: "room_type",
      roomIds: ["a", "b"],
    });
    expect(parseRoomMapping({})).toBeNull();
  });

  it("formats a friendly 'synced … ago'", () => {
    const now = new Date("2026-06-06T12:00:00Z");
    expect(syncedAgo(null, now)).toBe("not synced yet");
    expect(syncedAgo("2026-06-06T11:58:00Z", now)).toBe("synced 2m ago");
    expect(syncedAgo("2026-06-06T09:00:00Z", now)).toBe("synced 3h ago");
    expect(syncedAgo("2026-06-04T12:00:00Z", now)).toBe("synced 2d ago");
  });
});
