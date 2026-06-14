import { describe, it, expect } from "vitest";
import { computeStats, resolveRange, type StatsBooking, type StatsRange } from "@/lib/stats";
import type { DayOverride, RoomRow } from "@/lib/bookings";
import { nightsBetween } from "@/lib/utils";

const room = (id: string): RoomRow => ({ id, name: id, capacity: 2, default_price: 1000 });

function bk(
  o: Partial<StatsBooking> & Pick<StatsBooking, "room_id" | "check_in" | "check_out">,
): StatsBooking {
  return { total_amount: 0, paid_amount: 0, source: "direct", status: "confirmed", ...o };
}

const block = (room_id: string, date: string): Pick<DayOverride, "room_id" | "date" | "is_blocked"> => ({
  room_id,
  date,
  is_blocked: true,
});

const customRange = (start: string, end: string): StatsRange => ({ key: "custom", start, end });

describe("computeStats — occupancy", () => {
  it("booked ÷ available room-nights: 2 rooms × 30 days, 15 booked → 25%", () => {
    const rooms = [room("A"), room("B")];
    const bookings = [
      bk({ room_id: "A", check_in: "2026-06-01", check_out: "2026-06-11" }), // 10 nights
      bk({ room_id: "B", check_in: "2026-06-01", check_out: "2026-06-06" }), // 5 nights
    ];
    const stats = computeStats(rooms, bookings, [], customRange("2026-06-01", "2026-06-30"));
    expect(stats.bookedRoomNights).toBe(15);
    expect(stats.availableRoomNights).toBe(60);
    expect(stats.occupancyPct).toBe(25);
  });

  it("owner-blocked nights reduce the available denominator", () => {
    const rooms = [room("A")];
    const bookings = [bk({ room_id: "A", check_in: "2026-08-01", check_out: "2026-08-04" })]; // 3 nights
    const overrides = [block("A", "2026-08-05")]; // 1 blocked night in range
    const stats = computeStats(rooms, bookings, overrides, customRange("2026-08-01", "2026-08-10"));
    expect(stats.availableRoomNights).toBe(9); // 1 room × 10 days − 1 blocked
    expect(stats.bookedRoomNights).toBe(3);
    expect(stats.occupancyPct).toBe(33); // round(3 / 9 × 100)
  });
});

describe("computeStats — money", () => {
  const rooms = [room("A"), room("B")];
  const bookings = [
    bk({ room_id: "A", check_in: "2026-06-01", check_out: "2026-06-11", total_amount: 10000, paid_amount: 8000, source: "direct" }),
    bk({ room_id: "B", check_in: "2026-06-01", check_out: "2026-06-06", total_amount: 5000, paid_amount: 5000, source: "airbnb" }),
  ];
  const stats = computeStats(rooms, bookings, [], customRange("2026-06-01", "2026-06-30"));

  it("revenue = Σ paid_amount of overlapping bookings", () => {
    expect(stats.revenue).toBe(13000);
  });

  it("pending = Σ (total_amount − paid_amount)", () => {
    expect(stats.pending).toBe(2000);
  });

  it("counts bookings, check-ins and check-outs in range", () => {
    expect(stats.bookings).toBe(2);
    expect(stats.checkIns).toBe(2);
    expect(stats.checkOuts).toBe(2);
  });

  it("ADR = revenue ÷ booked room-nights", () => {
    expect(stats.adr).toBe(Math.round(13000 / 15)); // 867
  });

  it("source breakdown totals equal the booking totals", () => {
    const sumBookings = stats.bySource.reduce((s, x) => s + x.bookings, 0);
    const sumRevenue = stats.bySource.reduce((s, x) => s + x.revenue, 0);
    expect(sumBookings).toBe(stats.bookings);
    expect(sumRevenue).toBe(stats.revenue);
  });
});

describe("computeStats — guards & range", () => {
  it("ADR is 0 (no crash) when nothing is booked in range", () => {
    const rooms = [room("A")];
    const outside = [bk({ room_id: "A", check_in: "2026-06-01", check_out: "2026-06-03" })];
    const stats = computeStats(rooms, outside, [], customRange("2026-07-01", "2026-07-05"));
    expect(stats.bookedRoomNights).toBe(0);
    expect(stats.adr).toBe(0);
    expect(stats.revenue).toBe(0);
    expect(stats.bookings).toBe(0);
  });

  it("narrowing the range recomputes the counts", () => {
    const rooms = [room("A")];
    const bookings = [bk({ room_id: "A", check_in: "2026-06-01", check_out: "2026-06-05" })];
    const wide = computeStats(rooms, bookings, [], customRange("2026-06-01", "2026-06-30"));
    const narrow = computeStats(rooms, bookings, [], customRange("2026-06-20", "2026-06-25"));
    expect(wide.bookings).toBe(1);
    expect(narrow.bookings).toBe(0); // the stay is over before this window
  });
});

describe("resolveRange", () => {
  it("today is a single day", () => {
    expect(resolveRange("today", "2026-06-14")).toEqual({ key: "today", start: "2026-06-14", end: "2026-06-14" });
  });

  it("month spans the first to the last calendar day", () => {
    expect(resolveRange("month", "2026-06-14")).toEqual({ key: "month", start: "2026-06-01", end: "2026-06-30" });
  });

  it("week is a Monday-anchored 7-day span containing today", () => {
    const r = resolveRange("week", "2026-06-14");
    expect(nightsBetween(r.start, r.end)).toBe(6); // 7 inclusive days
    expect(r.start <= "2026-06-14" && "2026-06-14" <= r.end).toBe(true);
  });

  it("clamps an inverted custom range so end ≥ start", () => {
    expect(resolveRange("custom", "2026-06-14", { start: "2026-05-10", end: "2026-05-01" })).toEqual({
      key: "custom",
      start: "2026-05-10",
      end: "2026-05-10",
    });
  });
});
