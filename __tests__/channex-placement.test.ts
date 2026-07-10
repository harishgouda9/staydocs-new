import { describe, it, expect } from "vitest";
import {
  buildOccupancy,
  findFreeRoom,
  placeStay,
  type PlacementBooking,
} from "@/lib/channex/placement";

const bk = (
  id: string,
  room: string,
  ci: string,
  co: string,
  status: PlacementBooking["status"] = "confirmed",
): PlacementBooking => ({ id, room_id: room, check_in: ci, check_out: co, status });

describe("placement — any free room in the set, conflict when all full", () => {
  it("places an incoming stay into the first free room of the set", () => {
    const occ = buildOccupancy([bk("x", "r1", "2026-06-12", "2026-06-14")], ["r1", "r2"]);
    expect(placeStay(occ, ["r1", "r2"], "2026-06-12", "2026-06-14", "new")).toEqual({
      placed: true,
      roomId: "r2",
    });
  });

  it("conflicts with the blocker id only when EVERY room is full", () => {
    const occ = buildOccupancy(
      [bk("a", "r1", "2026-06-12", "2026-06-14"), bk("b", "r2", "2026-06-12", "2026-06-14")],
      ["r1", "r2"],
    );
    const p = placeStay(occ, ["r1", "r2"], "2026-06-12", "2026-06-14", "new");
    expect(p.placed).toBe(false);
    if (!p.placed) expect(p.conflictingBookingId).toBe("a"); // blocker from the first room
  });

  it("a cancelled booking does not occupy its room", () => {
    const occ = buildOccupancy([bk("x", "r1", "2026-06-12", "2026-06-14", "cancelled")], ["r1"]);
    expect(findFreeRoom(occ, ["r1"], "2026-06-12", "2026-06-14")).toBe("r1");
  });

  it("treats an adjacent stay as free (half-open)", () => {
    const occ = buildOccupancy([bk("x", "r1", "2026-06-12", "2026-06-14")], ["r1"]);
    expect(findFreeRoom(occ, ["r1"], "2026-06-14", "2026-06-16")).toBe("r1");
  });

  it("records each placement so two same-day arrivals split across the rooms", () => {
    const occ = buildOccupancy([], ["r1", "r2"]);
    const p1 = placeStay(occ, ["r1", "r2"], "2026-06-12", "2026-06-14", "A");
    const p2 = placeStay(occ, ["r1", "r2"], "2026-06-12", "2026-06-14", "B");
    expect(p1.placed && p2.placed).toBe(true);
    if (p1.placed && p2.placed) {
      expect(new Set([p1.roomId, p2.roomId])).toEqual(new Set(["r1", "r2"]));
    }
  });
});
