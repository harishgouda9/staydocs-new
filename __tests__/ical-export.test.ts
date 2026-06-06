import { describe, it, expect } from "vitest";
import {
  buildICalFeed,
  roomOccupancy,
  roomTypeOccupancy,
  type OccBooking,
  type OccBlock,
} from "@/lib/ical/export";

const NOW = new Date("2026-06-01T00:00:00Z");

/** Bookings that DELIBERATELY carry PII fields, to prove the builder ignores them. */
const withPII = [
  { id: "b1", room_id: "r1", check_in: "2026-06-12", check_out: "2026-06-14", source: "airbnb", status: "confirmed", guest_name: "Anita Desai", guest_phone: "+919812345678", total_amount: 5400 },
  { id: "b2", room_id: "r1", check_in: "2026-06-16", check_out: "2026-06-18", source: "direct", status: "confirmed", guest_name: "Rohan Patel", guest_phone: "+919800000000", total_amount: 9000 },
] as unknown as OccBooking[];

describe("export feed — privacy (the reviewer gate)", () => {
  it("emits only SUMMARY:Unavailable and never any guest PII", () => {
    const events = roomOccupancy(withPII, [], { roomId: "r1" });
    const ics = buildICalFeed(events, { now: NOW });

    // Zero PII reaches the public feed.
    expect(ics).not.toContain("Anita");
    expect(ics).not.toContain("Desai");
    expect(ics).not.toContain("Rohan");
    expect(ics).not.toContain("9812345678");
    expect(ics).not.toContain("5400");
    expect(ics).not.toContain("9000");

    // The only SUMMARY anywhere is the literal "Unavailable", once per event.
    const summaries = ics.match(/SUMMARY:.*/g) ?? [];
    expect(summaries).toHaveLength(2);
    expect(summaries.every((s) => s.trim() === "SUMMARY:Unavailable")).toBe(true);
  });

  it("is a structurally valid VCALENDAR with VALUE=DATE and stable UIDs", () => {
    const blocks: OccBlock[] = [{ id: "o1", room_id: "r1", date: "2026-06-20", is_blocked: true }];
    const events = roomOccupancy(withPII, blocks, { roomId: "r1" });
    const ics = buildICalFeed(events, { now: NOW });

    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe((ics.match(/END:VEVENT/g) ?? []).length);

    // Half-open all-day dates, no time component.
    expect(ics).toContain("DTSTART;VALUE=DATE:20260612");
    expect(ics).toContain("DTEND;VALUE=DATE:20260614");
    // Stable, namespaced UIDs (idempotent across OTA refreshes).
    expect(ics).toContain("UID:booking-b1@staydocs.in");
    expect(ics).toContain("UID:block-o1@staydocs.in");
    // A block is one night [date, date+1).
    expect(ics).toContain("DTSTART;VALUE=DATE:20260620");
    expect(ics).toContain("DTEND;VALUE=DATE:20260621");
  });

  it("excludes bookings from the OTA that will import this feed (echo prevention)", () => {
    const events = roomOccupancy(withPII, [], { roomId: "r1", excludeSource: "airbnb" });
    const ics = buildICalFeed(events, { now: NOW });
    // b1 (airbnb) is excluded; b2 (direct) stays.
    expect(ics).not.toContain("UID:booking-b1@staydocs.in");
    expect(ics).toContain("UID:booking-b2@staydocs.in");
  });

  it("drops cancelled bookings", () => {
    const cancelled = [
      { id: "b9", room_id: "r1", check_in: "2026-07-01", check_out: "2026-07-03", source: "direct", status: "cancelled" },
    ] as unknown as OccBooking[];
    const events = roomOccupancy(cancelled, [], { roomId: "r1" });
    expect(events).toHaveLength(0);
  });
});

describe("room-type export — blocks only when ALL N rooms are full", () => {
  const rooms = ["r1", "r2"];

  it("does NOT block a night while any room in the type is free", () => {
    const bookings = [
      { id: "b1", room_id: "r1", check_in: "2026-06-12", check_out: "2026-06-14", source: "direct", status: "confirmed" },
    ] as unknown as OccBooking[];
    const events = roomTypeOccupancy(rooms, bookings, []);
    expect(events).toHaveLength(0); // r2 still free on 12–13
  });

  it("blocks the night only once every room is booked or blocked", () => {
    const bookings = [
      { id: "b1", room_id: "r1", check_in: "2026-06-12", check_out: "2026-06-14", source: "direct", status: "confirmed" },
      { id: "b2", room_id: "r2", check_in: "2026-06-12", check_out: "2026-06-14", source: "agoda", status: "confirmed" },
    ] as unknown as OccBooking[];
    const events = roomTypeOccupancy(rooms, bookings, []);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ uid: "unavail-2026-06-12", start: "2026-06-12", end: "2026-06-14" });
  });

  it("counts an owner block toward the last free room", () => {
    const bookings = [
      { id: "b1", room_id: "r1", check_in: "2026-06-12", check_out: "2026-06-13", source: "direct", status: "confirmed" },
    ] as unknown as OccBooking[];
    const blocks: OccBlock[] = [{ id: "o1", room_id: "r2", date: "2026-06-12", is_blocked: true }];
    const events = roomTypeOccupancy(rooms, bookings, blocks);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ start: "2026-06-12", end: "2026-06-13" });
  });

  it("excludes the importing OTA's own bookings before aggregating (echo)", () => {
    const bookings = [
      { id: "b1", room_id: "r1", check_in: "2026-06-12", check_out: "2026-06-14", source: "direct", status: "confirmed" },
      { id: "b2", room_id: "r2", check_in: "2026-06-12", check_out: "2026-06-14", source: "airbnb", status: "confirmed" },
    ] as unknown as OccBooking[];
    // From Airbnb's feed, b2 (airbnb) doesn't count → r2 effectively free → not sold out.
    const events = roomTypeOccupancy(rooms, bookings, [], { excludeSource: "airbnb" });
    expect(events).toHaveLength(0);
  });
});
