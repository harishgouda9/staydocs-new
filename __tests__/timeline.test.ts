import { describe, it, expect } from "vitest";
import {
  barsForRoom,
  buildDays,
  colOf,
  computeWindow,
  conflictSegments,
  roomTodayStatus,
} from "@/lib/timeline";
import type { ActiveBooking } from "@/lib/bookings";

let seq = 0;
function bk(o: Partial<ActiveBooking> & Pick<ActiveBooking, "check_in" | "check_out">): ActiveBooking {
  seq += 1;
  return {
    id: `b${seq}`,
    client_id: null,
    room_id: "r1",
    room_name: "Room",
    guest_name: "Guest",
    guest_phone: null,
    total_guests: null,
    total_amount: null,
    paid_amount: null,
    source: "direct",
    status: "confirmed",
    ...o,
  };
}

const AXIS = "2026-06-07";
const TOTAL = 66;

describe("buildDays", () => {
  it("spans before+after+1 days with today in the middle", () => {
    const days = buildDays("2026-06-14", 7, 58);
    expect(days).toHaveLength(66);
    expect(days[0]).toBe("2026-06-07");
    expect(days[7]).toBe("2026-06-14");
    expect(days[65]).toBe("2026-08-11");
  });
});

describe("barsForRoom", () => {
  it("places a bar at the check-in column spanning its nights", () => {
    const [bar] = barsForRoom([bk({ check_in: "2026-06-13", check_out: "2026-06-16" })], AXIS, TOTAL);
    expect(bar).toMatchObject({ startIdx: 6, span: 3, clippedStart: false, clippedEnd: false });
  });

  it("clips a stay that begins before the axis", () => {
    const [bar] = barsForRoom([bk({ check_in: "2026-06-05", check_out: "2026-06-09" })], AXIS, TOTAL);
    expect(bar).toMatchObject({ startIdx: 0, span: 2, clippedStart: true });
  });

  it("drops a stay entirely outside the axis and skips cancelled", () => {
    expect(barsForRoom([bk({ check_in: "2026-06-04", check_out: "2026-06-07" })], AXIS, TOTAL)).toHaveLength(0);
    expect(
      barsForRoom([bk({ check_in: "2026-06-10", check_out: "2026-06-12", status: "cancelled" })], AXIS, TOTAL),
    ).toHaveLength(0);
  });
});

describe("computeWindow", () => {
  it("uses the fallback count when the viewport is unmeasured (jsdom/SSR)", () => {
    expect(computeWindow(0, 0, 44, 66, 28, 4)).toEqual({ start: 0, count: 36 });
  });

  it("derives the visible count from the viewport when measured", () => {
    expect(computeWindow(0, 440, 44, 66, 28, 4)).toEqual({ start: 0, count: 18 });
  });

  it("offsets the start by scroll (minus buffer) and clamps near the end", () => {
    expect(computeWindow(440, 0, 44, 66, 28, 4)).toEqual({ start: 6, count: 36 });
    expect(computeWindow(2904, 0, 44, 66, 28, 4)).toEqual({ start: 62, count: 4 });
  });
});

describe("colOf", () => {
  it("returns the axis index, or -1 outside the axis", () => {
    expect(colOf(AXIS, "2026-06-07", TOTAL)).toBe(0);
    expect(colOf(AXIS, "2026-06-14", TOTAL)).toBe(7);
    expect(colOf(AXIS, "2026-06-06", TOTAL)).toBe(-1);
    expect(colOf(AXIS, "2027-01-01", TOTAL)).toBe(-1);
  });
});

describe("conflictSegments", () => {
  it("maps a room+date conflict to a clipped column span", () => {
    const segs = conflictSegments(
      [{ id: "c1", room_id: "r1", incoming_check_in: "2026-06-10", incoming_check_out: "2026-06-12" }],
      AXIS,
      TOTAL,
    );
    expect(segs).toEqual([{ id: "c1", roomId: "r1", startIdx: 3, span: 2 }]);
  });

  it("skips conflicts with no room or no dates", () => {
    expect(
      conflictSegments([{ id: "c2", room_id: null, incoming_check_in: "2026-06-10", incoming_check_out: "2026-06-12" }], AXIS, TOTAL),
    ).toHaveLength(0);
    expect(
      conflictSegments([{ id: "c3", room_id: "r1", incoming_check_in: null, incoming_check_out: null }], AXIS, TOTAL),
    ).toHaveLength(0);
  });
});

describe("roomTodayStatus", () => {
  it("is booked when a stay covers tonight, available otherwise (cancelled ignored)", () => {
    const today = "2026-06-14";
    expect(roomTodayStatus([bk({ check_in: "2026-06-13", check_out: "2026-06-16" })], today)).toBe("booked");
    expect(roomTodayStatus([bk({ check_in: "2026-06-10", check_out: "2026-06-14" })], today)).toBe("available"); // checks out today
    expect(roomTodayStatus([bk({ check_in: "2026-06-13", check_out: "2026-06-16", status: "cancelled" })], today)).toBe("available");
  });
});
