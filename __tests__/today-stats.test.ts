import { describe, it, expect } from "vitest";
import { searchBookings, todayStats } from "@/lib/today";
import type { ActiveBooking, RoomRow } from "@/lib/bookings";

const TODAY = "2026-06-14";

let seq = 0;
function bk(o: Partial<ActiveBooking> = {}): ActiveBooking {
  seq += 1;
  return {
    id: `b${seq}`,
    client_id: null,
    room_id: "r1",
    room_name: "Room",
    guest_name: "Guest",
    guest_phone: null,
    total_guests: null,
    check_in: TODAY,
    check_out: "2026-06-15",
    total_amount: null,
    paid_amount: null,
    source: "direct",
    status: "confirmed",
    ...o,
  };
}

const room = (id: string): RoomRow => ({ id, name: id, capacity: 2, default_price: 1000 });

describe("todayStats", () => {
  it("occupancy counts distinct rooms filled tonight (half-open), not arrivals/departures", () => {
    const rooms = [room("r1"), room("r2")];
    const bookings = [
      bk({ room_id: "r1", check_in: "2026-06-13", check_out: "2026-06-16" }), // stays tonight
      bk({ room_id: "r2", check_in: "2026-06-12", check_out: TODAY }), // checks out today → not tonight
    ];
    expect(todayStats(rooms, bookings, TODAY).occupancyPct).toBe(50);
  });

  it("two bookings in the same room tonight still count that room once", () => {
    const rooms = [room("r1"), room("r2")];
    const bookings = [
      bk({ room_id: "r1", check_in: "2026-06-13", check_out: "2026-06-15" }),
      bk({ room_id: "r1", check_in: TODAY, check_out: "2026-06-16" }),
    ];
    expect(todayStats(rooms, bookings, TODAY).occupancyPct).toBe(50);
  });

  it("exposes occupied/total as counts for the front-desk strip (e.g. 1/2)", () => {
    const rooms = [room("r1"), room("r2")];
    const bookings = [bk({ room_id: "r1", check_in: TODAY, check_out: "2026-06-16" })];
    const stats = todayStats(rooms, bookings, TODAY);
    expect(stats.occupied).toBe(1);
    expect(stats.roomCount).toBe(2);
  });

  it("revenue and pending sum only today's arrivals; nulls and overpayment never go negative", () => {
    const rooms = [room("r1")];
    const bookings = [
      bk({ check_in: TODAY, total_amount: 5000, paid_amount: 2000 }), // +5000 rev, +3000 pending
      bk({ check_in: TODAY, total_amount: 3000, paid_amount: 3000 }), // +3000 rev, paid in full
      bk({ check_in: TODAY, total_amount: null, paid_amount: null }), // unknown amount → ignored
      bk({ check_in: TODAY, total_amount: 1000, paid_amount: 1500 }), // +1000 rev, overpaid → no negative
      bk({ check_in: "2026-06-13", total_amount: 9999, paid_amount: 0 }), // not arriving today → ignored
    ];
    const stats = todayStats(rooms, bookings, TODAY);
    expect(stats.revenue).toBe(9000);
    expect(stats.pending).toBe(3000);
  });

  it("occupancy is 0 when there are no rooms (no divide-by-zero)", () => {
    expect(todayStats([], [bk({ check_in: TODAY })], TODAY).occupancyPct).toBe(0);
  });
});

describe("searchBookings", () => {
  const bookings = [
    bk({ guest_name: "Anita Desai", guest_phone: "+91 98765 43210" }),
    bk({ guest_name: "Ravi Kumar", guest_phone: "9000011111" }),
    bk({ guest_name: "Anil", guest_phone: null }),
  ];

  it("matches guest name case-insensitively", () => {
    expect(searchBookings(bookings, "anita").map((b) => b.guest_name)).toEqual(["Anita Desai"]);
  });

  it("matches by phone digits, ignoring spaces and country code formatting", () => {
    expect(searchBookings(bookings, "98765").map((b) => b.guest_name)).toEqual(["Anita Desai"]);
  });

  it("returns nothing for an empty or whitespace query (results stay hidden)", () => {
    expect(searchBookings(bookings, "")).toEqual([]);
    expect(searchBookings(bookings, "   ")).toEqual([]);
  });

  it("returns nothing when no booking matches", () => {
    expect(searchBookings(bookings, "zzz")).toEqual([]);
  });

  it("orders results by guest name", () => {
    const rows = [bk({ guest_name: "Zoya" }), bk({ guest_name: "Aarav" }), bk({ guest_name: "Bhavna" })];
    expect(searchBookings(rows, "a").map((b) => b.guest_name)).toEqual(["Aarav", "Bhavna", "Zoya"]);
  });
});
