import { describe, it, expect, beforeEach } from "vitest";
import { getAvailableRooms, isRangeBlocked } from "@/lib/availability";
import { blockedDatesByRoom, type BookingsData } from "@/lib/bookings";
import {
  applyDemoOverrides,
  demoLoad,
  demoSetOverrides,
  resetDemoStore,
  seedStore,
} from "@/lib/demo-store";
import { applyOverrideOptimistic } from "@/lib/hooks/optimistic";
import { addDays, todayIST } from "@/lib/utils";

const today = todayIST();
const rooms = [
  { id: "room-a", name: "A" },
  { id: "room-b", name: "B" },
];

beforeEach(() => resetDemoStore());

// ── the block predicate ───────────────────────────────────────────────────────
describe("isRangeBlocked — a blocked night makes the stay unavailable", () => {
  it("blocks a stay whose nights include the blocked date", () => {
    expect(isRangeBlocked(["2026-06-12"], "2026-06-12", "2026-06-14")).toBe(true);
  });
  it("does not block when the blocked date is the checkout morning (half-open)", () => {
    expect(isRangeBlocked(["2026-06-14"], "2026-06-12", "2026-06-14")).toBe(false);
  });
  it("ignores a block outside the range", () => {
    expect(isRangeBlocked(["2026-06-11"], "2026-06-12", "2026-06-14")).toBe(false);
  });
});

// ── the Phase-4 requirement: a blocked date is excluded from Quick Add ──────────
describe("getAvailableRooms excludes an owner-blocked room", () => {
  it("drops a room with a blocked night in the chosen range", () => {
    const blocked = new Map([["room-a", ["2026-06-12"]]]);
    const free = getAvailableRooms(rooms, [], "2026-06-12", "2026-06-13", undefined, blocked);
    expect(free.map((r) => r.id)).toEqual(["room-b"]);
  });
  it("keeps the room once the block clears (adjacent night is free)", () => {
    const blocked = new Map([["room-a", ["2026-06-12"]]]);
    const free = getAvailableRooms(rooms, [], "2026-06-13", "2026-06-14", undefined, blocked);
    expect(free.map((r) => r.id).sort()).toEqual(["room-a", "room-b"]);
  });
});

// ── demo persistence (block → load → unavailable) ──────────────────────────────
describe("demo block — persists and feeds Quick Add availability", () => {
  const checkIn = addDays(today, 20); // far from any seeded booking
  const checkOut = addDays(today, 21);

  it("a block persists and the room is then excluded from available rooms", () => {
    const before = getAvailableRooms(
      demoLoad().rooms,
      demoLoad().bookings,
      checkIn,
      checkOut,
      undefined,
      blockedDatesByRoom(demoLoad().overrides),
    );
    expect(before.map((r) => r.id)).toContain("demo-room-sea");

    const res = demoSetOverrides({ propertyId: "p1", roomId: "demo-room-sea", dates: [checkIn], isBlocked: true });
    expect(res.ok).toBe(true);

    const data = demoLoad();
    expect(data.overrides.some((o) => o.room_id === "demo-room-sea" && o.date === checkIn && o.is_blocked)).toBe(true);

    const after = getAvailableRooms(
      data.rooms,
      data.bookings,
      checkIn,
      checkOut,
      undefined,
      blockedDatesByRoom(data.overrides),
    );
    expect(after.map((r) => r.id)).not.toContain("demo-room-sea");
    expect(after.map((r) => r.id)).toContain("demo-room-garden");
  });

  it("unblocking removes the override and frees the room again", () => {
    demoSetOverrides({ propertyId: "p1", roomId: "demo-room-sea", dates: [checkIn], isBlocked: true });
    demoSetOverrides({ propertyId: "p1", roomId: "demo-room-sea", dates: [checkIn], isBlocked: false });

    const data = demoLoad();
    expect(data.overrides.some((o) => o.room_id === "demo-room-sea" && o.date === checkIn)).toBe(false);
    const free = getAvailableRooms(
      data.rooms,
      data.bookings,
      checkIn,
      checkOut,
      undefined,
      blockedDatesByRoom(data.overrides),
    );
    expect(free.map((r) => r.id)).toContain("demo-room-sea");
  });

  it("a price override persists without blocking the room", () => {
    demoSetOverrides({ propertyId: "p1", roomId: "demo-room-sea", dates: [checkIn], priceOverride: 3200 });
    const data = demoLoad();
    const row = data.overrides.find((o) => o.room_id === "demo-room-sea" && o.date === checkIn);
    expect(row?.price_override).toBe(3200);
    expect(row?.is_blocked).toBeFalsy();
    const free = getAvailableRooms(data.rooms, data.bookings, checkIn, checkOut, undefined, blockedDatesByRoom(data.overrides));
    expect(free.map((r) => r.id)).toContain("demo-room-sea");
  });
});

// ── pure transforms (no storage / no React) ────────────────────────────────────
describe("applyDemoOverrides — pure multi-date upsert", () => {
  it("blocks several dates at once and drops fully-cleared rows", () => {
    const store = seedStore(today);
    const dates = [addDays(today, 30), addDays(today, 31)];
    applyDemoOverrides(store, { propertyId: "demo-property", roomId: "demo-room-sea", dates, isBlocked: true });
    expect(store.overrides.filter((o) => dates.includes(o.date) && o.is_blocked)).toHaveLength(2);

    applyDemoOverrides(store, { propertyId: "demo-property", roomId: "demo-room-sea", dates, isBlocked: false });
    expect(store.overrides.some((o) => dates.includes(o.date))).toBe(false);
  });
});

describe("applyOverrideOptimistic — cache transform with rollback safety", () => {
  const base = (): BookingsData => ({
    rooms: [{ id: "room-a", name: "A", capacity: 2, default_price: 2000 }],
    bookings: [],
    overrides: [],
  });

  it("adds a block without mutating the previous cache", () => {
    const prev = base();
    const next = applyOverrideOptimistic(prev, { propertyId: "p1", roomId: "room-a", dates: ["2026-06-20"], isBlocked: true });
    expect(next.overrides.some((o) => o.date === "2026-06-20" && o.is_blocked)).toBe(true);
    expect(prev.overrides).toHaveLength(0); // untouched — rollback is safe
  });

  it("drops a row when block and price are both cleared", () => {
    const prev: BookingsData = {
      ...base(),
      overrides: [{ id: "o1", room_id: "room-a", date: "2026-06-20", price_override: null, is_blocked: true, note: null }],
    };
    const next = applyOverrideOptimistic(prev, { propertyId: "p1", roomId: "room-a", dates: ["2026-06-20"], isBlocked: false });
    expect(next.overrides).toHaveLength(0);
  });
});
