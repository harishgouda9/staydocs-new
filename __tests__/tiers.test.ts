import { describe, it, expect } from "vitest";
import {
  roomCapReached,
  bookingCapReached,
  icalChannelCapReached,
  TIER_LIMITS,
  MAX_PROPERTIES_PER_ACCOUNT,
} from "@/lib/tiers";

describe("roomCapReached — per-property room ceiling by tier", () => {
  it("a Free property blocks the 6th room", () => {
    expect(roomCapReached(5, 1, "free")).toBe(true);
    expect(roomCapReached(4, 1, "free")).toBe(false);
  });

  it("at 5 rooms a Free property blocks but a Pro property still allows", () => {
    expect(roomCapReached(5, 1, "free")).toBe(true);
    expect(roomCapReached(5, 1, "pro")).toBe(false);
  });

  it("Pro caps at 25 rooms", () => {
    expect(roomCapReached(24, 1, "pro")).toBe(false);
    expect(roomCapReached(25, 1, "pro")).toBe(true);
  });

  it("Max caps at 100 rooms", () => {
    expect(roomCapReached(99, 1, "max")).toBe(false);
    expect(roomCapReached(100, 1, "max")).toBe(true);
  });
});

describe("bookingCapReached — per-property monthly booking ceiling", () => {
  it("a Free property is capped at 30 bookings, not at 29", () => {
    expect(bookingCapReached(30, "free")).toBe(true);
    expect(bookingCapReached(29, "free")).toBe(false);
  });

  it("Pro and Max are never capped (unlimited bookings)", () => {
    expect(bookingCapReached(30, "pro")).toBe(false);
    expect(bookingCapReached(30, "max")).toBe(false);
  });
});

describe("icalChannelCapReached — per-property calendar-link ceiling", () => {
  it("a Free property is capped at 1 link, not at 0", () => {
    expect(icalChannelCapReached(1, "free")).toBe(true);
    expect(icalChannelCapReached(0, "free")).toBe(false);
  });

  it("Pro and Max are never capped (unlimited links)", () => {
    expect(icalChannelCapReached(1, "pro")).toBe(false);
    expect(icalChannelCapReached(1, "max")).toBe(false);
  });
});

describe("tier constants", () => {
  it("Max allows up to 100 rooms per property", () => {
    expect(TIER_LIMITS.max.roomsPerProperty).toBe(100);
  });

  it("an account may hold up to 10 properties", () => {
    expect(MAX_PROPERTIES_PER_ACCOUNT).toBe(10);
  });
});
