import { describe, it, expect } from "vitest";
import {
  buildMonths,
  datesInRange,
  hasBookedOrBlocked,
  isContiguous,
  isSelectable,
  mondayIndex,
  nightsByDate,
  resolveCellState,
  type CellState,
} from "@/lib/calendar";
import type { BookingLike } from "@/lib/availability";

const TODAY = "2026-06-15";
const booking = (ci: string, co: string, status: BookingLike["status"] = "confirmed"): BookingLike => ({
  id: "b1",
  room_id: "r1",
  guest_name: "Asha",
  check_in: ci,
  check_out: co,
  status,
});

// ── the 9 validated cell states (04-UIUX-BRIEF §6) ───────────────────────────
describe("resolveCellState — the 9 states", () => {
  const cases: Array<[string, Parameters<typeof resolveCellState>[0], CellState]> = [
    ["spacer", { date: null, today: TODAY }, "spacer"],
    ["past-blank", { date: "2026-06-10", today: TODAY }, "past-blank"],
    ["past-booked", { date: "2026-06-10", today: TODAY, booking: booking("2026-06-09", "2026-06-12") }, "past-booked"],
    ["available", { date: "2026-06-20", today: TODAY }, "available"],
    ["upcoming-booked", { date: "2026-06-20", today: TODAY, booking: booking("2026-06-19", "2026-06-22") }, "upcoming-booked"],
    ["today", { date: TODAY, today: TODAY }, "today"],
    ["selected", { date: "2026-06-20", today: TODAY, selected: true, multi: false }, "selected"],
    ["range", { date: "2026-06-20", today: TODAY, selected: true, multi: true }, "range"],
    ["blocked", { date: "2026-06-20", today: TODAY, blocked: true }, "blocked"],
  ];

  it.each(cases)("resolves %s", (_name, input, expected) => {
    expect(resolveCellState(input)).toBe(expected);
  });

  it("a booking outranks a selection (you can't block over a stay)", () => {
    expect(
      resolveCellState({ date: "2026-06-20", today: TODAY, booking: booking("2026-06-19", "2026-06-22"), selected: true }),
    ).toBe("upcoming-booked");
  });

  it("a selection outranks blocked and today (ink fill while acting)", () => {
    expect(resolveCellState({ date: "2026-06-20", today: TODAY, blocked: true, selected: true })).toBe("selected");
    expect(resolveCellState({ date: TODAY, today: TODAY, selected: true })).toBe("selected");
  });

  it("today shows the today state (sage ring, never red/amber)", () => {
    expect(resolveCellState({ date: TODAY, today: TODAY })).toBe("today");
  });
});

// ── selectability ─────────────────────────────────────────────────────────────
describe("isSelectable", () => {
  it("is true for today or later with no booking", () => {
    expect(isSelectable(TODAY, TODAY)).toBe(true);
    expect(isSelectable("2026-06-20", TODAY)).toBe(true);
  });
  it("is false for the past or a booked night", () => {
    expect(isSelectable("2026-06-10", TODAY)).toBe(false);
    expect(isSelectable("2026-06-20", TODAY, booking("2026-06-19", "2026-06-22"))).toBe(false);
  });
});

// ── multi-drag range ──────────────────────────────────────────────────────────
describe("datesInRange — the multi-drag selection", () => {
  it("returns the inclusive ascending range", () => {
    expect(datesInRange("2026-06-12", "2026-06-15")).toEqual([
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15",
    ]);
  });
  it("works when dragged upward (ends reversed)", () => {
    expect(datesInRange("2026-06-15", "2026-06-12")).toEqual([
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15",
    ]);
  });
  it("a single date is a range of one (a tap)", () => {
    expect(datesInRange("2026-06-12", "2026-06-12")).toEqual(["2026-06-12"]);
  });
  it("spans a month boundary", () => {
    expect(datesInRange("2026-06-29", "2026-07-02")).toEqual([
      "2026-06-29",
      "2026-06-30",
      "2026-07-01",
      "2026-07-02",
    ]);
  });
});

// ── set-based selection helpers (drive the ActionPanel "Book" rule) ───────────
describe("isContiguous", () => {
  it("is true for one unbroken ascending run", () => {
    expect(isContiguous(["2026-08-06", "2026-08-07", "2026-08-08"])).toBe(true);
  });
  it("is true for a single date or an empty set", () => {
    expect(isContiguous(["2026-08-06"])).toBe(true);
    expect(isContiguous([])).toBe(true);
  });
  it("is false when there is a gap (scattered dates)", () => {
    expect(isContiguous(["2026-08-06", "2026-08-09", "2026-08-12"])).toBe(false);
    expect(isContiguous(["2026-08-06", "2026-08-07", "2026-08-09"])).toBe(false);
  });
  it("spans a month boundary", () => {
    expect(isContiguous(["2026-06-29", "2026-06-30", "2026-07-01"])).toBe(true);
  });
});

describe("hasBookedOrBlocked", () => {
  const nights = new Map<string, BookingLike>([["2026-06-20", booking("2026-06-19", "2026-06-22")]]);
  const blocked = new Set(["2026-06-25"]);

  it("is true when a date is booked", () => {
    expect(hasBookedOrBlocked(["2026-06-19", "2026-06-20"], nights, blocked)).toBe(true);
  });
  it("is true when a date is owner-blocked", () => {
    expect(hasBookedOrBlocked(["2026-06-24", "2026-06-25"], nights, blocked)).toBe(true);
  });
  it("is false when every date is free", () => {
    expect(hasBookedOrBlocked(["2026-06-23", "2026-06-24"], nights, blocked)).toBe(false);
  });
});

// ── month builder ─────────────────────────────────────────────────────────────
describe("buildMonths", () => {
  it("builds N months from the start month with Monday-aligned spacers", () => {
    const months = buildMonths("2026-06-09", 3);
    expect(months).toHaveLength(3);
    expect(months[0].label).toBe("June 2026");
    expect(months[2].label).toBe("August 2026");

    const june = months[0];
    const leading = june.cells.filter((c) => c === null).length;
    expect(leading).toBe(mondayIndex("2026-06-01"));
    expect(june.cells.filter((c) => c !== null)).toHaveLength(30);
    expect(june.cells).toContain("2026-06-01");
    expect(june.cells).toContain("2026-06-30");
  });

  it("rolls the year over December → January", () => {
    const months = buildMonths("2026-12-01", 2);
    expect(months[0].label).toBe("December 2026");
    expect(months[1].label).toBe("January 2027");
  });
});

describe("mondayIndex", () => {
  it("is 0 for Monday and 6 for Sunday", () => {
    expect(mondayIndex("2024-01-01")).toBe(0); // a Monday
    expect(mondayIndex("2024-01-07")).toBe(6); // the Sunday after
  });
});

// ── nights map ────────────────────────────────────────────────────────────────
describe("nightsByDate", () => {
  it("maps every booked night to its booking (half-open)", () => {
    const map = nightsByDate([booking("2026-06-12", "2026-06-15")]);
    expect(Array.from(map.keys()).sort()).toEqual(["2026-06-12", "2026-06-13", "2026-06-14"]);
    expect(map.has("2026-06-15")).toBe(false); // checkout morning is free
  });
  it("skips cancelled stays", () => {
    const map = nightsByDate([booking("2026-06-12", "2026-06-15", "cancelled")]);
    expect(map.size).toBe(0);
  });
});
