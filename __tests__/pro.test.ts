import { describe, it, expect } from "vitest";
import { bookingCapReached, roomCapReached } from "@/lib/pro";

describe("bookingCapReached — free user blocked at the 31st booking (spec item 8)", () => {
  it("a free user with 29 bookings is not capped (30th allowed)", () => {
    expect(bookingCapReached(29, false)).toBe(false);
  });

  it("a free user with 30 bookings is capped (the 31st is blocked)", () => {
    expect(bookingCapReached(30, false)).toBe(true);
  });

  it("Pro is never capped at the free ceiling", () => {
    expect(bookingCapReached(30, true)).toBe(false);
  });

  it("Pro is never capped, even far past the free ceiling", () => {
    expect(bookingCapReached(1000, true)).toBe(false);
  });
});

describe("roomCapReached — free plan ceiling is 5 rooms", () => {
  it("adding 5 rooms to an empty property is fine for a free user", () => {
    expect(roomCapReached(0, 5, false)).toBe(false);
  });

  it("adding 6 rooms to an empty property pushes a free user over", () => {
    expect(roomCapReached(0, 6, false)).toBe(true);
  });

  it("adding a 3rd room (2 existing + 1) is fine for a free user", () => {
    expect(roomCapReached(2, 1, false)).toBe(false);
  });

  it("adding a 6th room (5 existing + 1) is over for a free user", () => {
    expect(roomCapReached(5, 1, false)).toBe(true);
  });

  it("Pro is unlimited rooms", () => {
    expect(roomCapReached(0, 25, true)).toBe(false);
  });
});
