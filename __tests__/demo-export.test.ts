import { describe, it, expect } from "vitest";
import { buildDemoImportInputs } from "@/lib/demo-export";
import type { ActiveBooking, RoomRow } from "@/lib/bookings";

const room = (id: string, name: string): RoomRow => ({ id, name, capacity: 2, default_price: 1000 });

const demoBooking = (over: Partial<ActiveBooking>): ActiveBooking => ({
  id: "d1",
  client_id: null,
  room_id: "demo-room-sea",
  room_name: "Sea View",
  guest_name: "Guest",
  guest_phone: null,
  total_guests: 2,
  check_in: "2026-07-01",
  check_out: "2026-07-03",
  total_amount: 4000,
  paid_amount: 2000,
  source: "direct",
  status: "confirmed",
  notes: null,
  ...over,
});

describe("buildDemoImportInputs", () => {
  it("returns nothing when the account has no rooms", () => {
    expect(buildDemoImportInputs([demoBooking({})], [], "p1")).toEqual([]);
  });

  it("maps demo rooms onto the real rooms by first-seen order and carries fields", () => {
    const demo = [
      demoBooking({ id: "a", room_id: "demo-room-sea", guest_name: "Anita", notes: "Cake" }),
      demoBooking({ id: "b", room_id: "demo-room-garden", guest_name: "Ravi" }),
    ];
    // Real rooms are sorted by name: "Loft" < "Suite".
    const real = [room("r-suite", "Suite"), room("r-loft", "Loft")];

    const inputs = buildDemoImportInputs(demo, real, "p1");
    expect(inputs).toHaveLength(2);
    // first demo room -> first sorted real room (Loft), second -> Suite
    expect(inputs[0].roomId).toBe("r-loft");
    expect(inputs[1].roomId).toBe("r-suite");
    expect(inputs[0].guestName).toBe("Anita");
    expect(inputs[0].notes).toBe("Cake");
    expect(inputs[0].source).toBe("direct");
  });

  it("wraps when there are more demo rooms than real rooms", () => {
    const demo = [
      demoBooking({ id: "a", room_id: "demo-1" }),
      demoBooking({ id: "b", room_id: "demo-2" }),
      demoBooking({ id: "c", room_id: "demo-3" }),
    ];
    const real = [room("only", "Only Room")];
    const inputs = buildDemoImportInputs(demo, real, "p1");
    expect(inputs.every((i) => i.roomId === "only")).toBe(true);
  });
});
