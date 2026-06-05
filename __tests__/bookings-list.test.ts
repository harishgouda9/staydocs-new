import { describe, it, expect } from "vitest";
import { filterBookings, pageBookings, type BookingFilter } from "@/lib/bookings-list";
import type { ActiveBooking } from "@/lib/bookings";

const TODAY = "2026-06-05";

function mk(over: Partial<ActiveBooking> & Pick<ActiveBooking, "check_in" | "check_out">): ActiveBooking {
  return {
    id: Math.random().toString(36).slice(2),
    client_id: null,
    room_id: "room-1",
    room_name: "Sea View",
    guest_name: "Test Guest",
    guest_phone: null,
    total_guests: 2,
    total_amount: 3000,
    paid_amount: 3000,
    source: "walk_in",
    status: "confirmed",
    ...over,
  };
}

const UPCOMING = mk({ id: "b-upcoming", check_in: "2026-06-10", check_out: "2026-06-12" });
const IN_HOUSE = mk({ id: "b-today", check_in: "2026-06-03", check_out: "2026-06-07" });
const PAST = mk({ id: "b-past", check_in: "2026-05-20", check_out: "2026-05-25" });
const CANCELLED = mk({
  id: "b-cancelled",
  check_in: "2026-06-10",
  check_out: "2026-06-12",
  status: "cancelled",
});

const ALL = [UPCOMING, IN_HOUSE, PAST, CANCELLED];

describe("filterBookings — five chips", () => {
  it('"all" returns non-cancelled, excludes cancelled', () => {
    const rows = filterBookings(ALL, "all", TODAY);
    expect(rows.map((r) => r.id)).toEqual(
      expect.arrayContaining([UPCOMING.id, IN_HOUSE.id, PAST.id]),
    );
    expect(rows.find((r) => r.id === CANCELLED.id)).toBeUndefined();
  });

  it('"upcoming" includes only future non-cancelled stays', () => {
    const rows = filterBookings(ALL, "upcoming", TODAY);
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(UPCOMING.id);
  });

  it('"today" includes stays where check_in <= today <= check_out (half-open)', () => {
    // IN_HOUSE: check_in 2026-06-03 ≤ today ≤ check_out 2026-06-07 ✓
    // UPCOMING: check_in 2026-06-10 > today ✗
    const rows = filterBookings(ALL, "today", TODAY);
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(IN_HOUSE.id);
  });

  it('"past" includes only stays whose check_out is before today', () => {
    const rows = filterBookings(ALL, "past", TODAY);
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(PAST.id);
  });

  it('"cancelled" includes only cancelled stays', () => {
    const rows = filterBookings(ALL, "cancelled", TODAY);
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(CANCELLED.id);
  });
});

describe("filterBookings — search", () => {
  it("matches guest name case-insensitively", () => {
    const data = [
      mk({ check_in: "2026-06-10", check_out: "2026-06-12", guest_name: "Anita Desai" }),
      mk({ check_in: "2026-06-10", check_out: "2026-06-12", guest_name: "Ravi Kumar" }),
    ];
    const rows = filterBookings(data, "all", TODAY, "anita");
    expect(rows).toHaveLength(1);
    expect(rows[0].guest_name).toBe("Anita Desai");
  });

  it("matches room name case-insensitively", () => {
    const data = [
      mk({ check_in: "2026-06-10", check_out: "2026-06-12", room_name: "Sea View" }),
      mk({ check_in: "2026-06-10", check_out: "2026-06-12", room_name: "Garden" }),
    ];
    const rows = filterBookings(data, "all", TODAY, "garden");
    expect(rows).toHaveLength(1);
    expect(rows[0].room_name).toBe("Garden");
  });

  it("empty search returns the full filtered set", () => {
    const rows = filterBookings(ALL, "all", TODAY, "");
    expect(rows.length).toBe(3); // all 3 non-cancelled
  });
});

describe("filterBookings — sort order", () => {
  const b1 = mk({ check_in: "2026-06-20", check_out: "2026-06-22" });
  const b2 = mk({ check_in: "2026-06-10", check_out: "2026-06-12" });

  it('"upcoming" sorts ascending (next arrival first)', () => {
    const rows = filterBookings([b1, b2], "upcoming", TODAY);
    expect(rows[0].check_in).toBe("2026-06-10");
    expect(rows[1].check_in).toBe("2026-06-20");
  });

  it('"all" sorts descending (newest check-in first)', () => {
    const rows = filterBookings([b2, b1], "all", TODAY);
    expect(rows[0].check_in).toBe("2026-06-20");
    expect(rows[1].check_in).toBe("2026-06-10");
  });
});

describe("pageBookings", () => {
  const items = Array.from({ length: 45 }, (_, i) =>
    mk({ id: `b-${i}`, check_in: "2026-06-10", check_out: "2026-06-12" }),
  );

  it("page 0 returns first pageSize rows and points to nextPage 1", () => {
    const { rows, nextPage } = pageBookings(items, 0, 20);
    expect(rows).toHaveLength(20);
    expect(nextPage).toBe(1);
  });

  it("page 2 (3rd page) returns all 45 rows and nextPage is null", () => {
    const { rows, nextPage } = pageBookings(items, 2, 20);
    expect(rows).toHaveLength(45);
    expect(nextPage).toBeNull();
  });

  it("a list shorter than pageSize returns everything and nextPage null", () => {
    const short = items.slice(0, 5);
    const { rows, nextPage } = pageBookings(short, 0, 20);
    expect(rows).toHaveLength(5);
    expect(nextPage).toBeNull();
  });
});
