import { describe, it, expect } from "vitest";
import {
  computeTypeAvailability,
  eachNight,
  type AvailBlock,
  type AvailBooking,
} from "@/lib/channex/availability";

const bk = (
  room_id: string,
  ci: string,
  co: string,
  status: AvailBooking["status"] = "confirmed",
): AvailBooking => ({ room_id, check_in: ci, check_out: co, status });

const blk = (room_id: string, date: string): AvailBlock => ({ room_id, date });

describe("eachNight", () => {
  it("lists inclusive date range", () => {
    expect(eachNight("2026-06-01", "2026-06-03")).toEqual([
      "2026-06-01",
      "2026-06-02",
      "2026-06-03",
    ]);
  });
  it("is empty for an inverted range", () => {
    expect(eachNight("2026-06-03", "2026-06-01")).toEqual([]);
  });
  it("crosses a month boundary correctly", () => {
    expect(eachNight("2026-01-31", "2026-02-01")).toEqual(["2026-01-31", "2026-02-01"]);
  });
});

describe("computeTypeAvailability — per-date free-room counts (docs/07 §3.1)", () => {
  const ROOMS = ["r1", "r2", "r3"]; // a 3-room type

  it("counts every member room free when nothing is booked or blocked", () => {
    expect(computeTypeAvailability(ROOMS, [], [], "2026-06-01", "2026-06-03")).toEqual({
      "2026-06-01": 3,
      "2026-06-02": 3,
      "2026-06-03": 3,
    });
  });

  it("reduces only the nights a booking covers; checkout morning is free again", () => {
    expect(
      computeTypeAvailability(
        ROOMS,
        [bk("r1", "2026-06-02", "2026-06-04")],
        [],
        "2026-06-01",
        "2026-06-04",
      ),
    ).toEqual({
      "2026-06-01": 3,
      "2026-06-02": 2,
      "2026-06-03": 2,
      "2026-06-04": 3, // half-open: checkout day frees the room
    });
  });

  it("a cancelled booking frees the night", () => {
    const a = computeTypeAvailability(
      ROOMS,
      [bk("r1", "2026-06-02", "2026-06-03", "cancelled")],
      [],
      "2026-06-02",
      "2026-06-02",
    );
    expect(a["2026-06-02"]).toBe(3);
  });

  it("a block on 1 of N rooms reduces the count by exactly 1", () => {
    const a = computeTypeAvailability(ROOMS, [], [blk("r2", "2026-06-02")], "2026-06-02", "2026-06-02");
    expect(a["2026-06-02"]).toBe(2);
  });

  it("counts an iCal-origin booking exactly like any other (engines stay consistent)", () => {
    // Origin is irrelevant to the math — a calendar-link booking occupies too.
    const a = computeTypeAvailability(
      ROOMS,
      [bk("r3", "2026-06-05", "2026-06-06")],
      [],
      "2026-06-05",
      "2026-06-05",
    );
    expect(a["2026-06-05"]).toBe(2);
  });

  it("never goes negative when a room is both booked and blocked (counted once)", () => {
    const a = computeTypeAvailability(
      ["r1"],
      [bk("r1", "2026-06-02", "2026-06-03")],
      [blk("r1", "2026-06-02")],
      "2026-06-02",
      "2026-06-02",
    );
    expect(a["2026-06-02"]).toBe(0);
  });

  it("ignores bookings and blocks for rooms outside the type", () => {
    const a = computeTypeAvailability(
      ROOMS,
      [bk("OTHER", "2026-06-02", "2026-06-03")],
      [blk("OTHER", "2026-06-02")],
      "2026-06-02",
      "2026-06-02",
    );
    expect(a["2026-06-02"]).toBe(3);
  });
});
