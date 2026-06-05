import { describe, it, expect, beforeEach } from "vitest";
import {
  demoCancel,
  demoCreate,
  demoLoad,
  evaluateDemoCreate,
  resetDemoStore,
  seedStore,
} from "@/lib/demo-store";
import { addDays, todayIST } from "@/lib/utils";
import type { BookingInput } from "@/lib/bookings";

const today = todayIST();

const mk = (over: Partial<BookingInput>): BookingInput => ({
  roomId: "demo-room-sea",
  guestName: "Test Guest",
  checkIn: today,
  checkOut: addDays(today, 1),
  source: "walk_in",
  ...over,
});

beforeEach(() => resetDemoStore());

describe("demo store — same conflict authority as the server, never throws", () => {
  it("blocks an overlapping walk-in and names the blocking guest", () => {
    const result = demoCreate(mk({ roomId: "demo-room-sea", checkIn: today, checkOut: addDays(today, 1) }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe("ConflictError");
      expect(result.conflict?.guestName).toBe("Anita Desai");
    }
  });

  it("allows a non-overlapping stay (adjacent is free, half-open)", () => {
    const result = demoCreate(mk({ roomId: "demo-room-sea", checkIn: addDays(today, 2), checkOut: addDays(today, 3) }));
    expect(result.ok).toBe(true);
  });

  it("allows the same room+dates once the blocker is cancelled", () => {
    const anita = demoLoad().bookings.find((b) => b.guest_name === "Anita Desai");
    expect(anita).toBeDefined();

    const blocked = demoCreate(mk({ roomId: "demo-room-sea", checkIn: today, checkOut: addDays(today, 1) }));
    expect(blocked.ok).toBe(false);

    demoCancel(anita!.id);

    const allowed = demoCreate(mk({ roomId: "demo-room-sea", checkIn: today, checkOut: addDays(today, 1) }));
    expect(allowed.ok).toBe(true);
  });

  it("adds a walk-in with only the required fields (no phone/guests/amount)", () => {
    const result = demoCreate(
      mk({ roomId: "demo-room-garden", checkIn: addDays(today, 5), checkOut: addDays(today, 6) }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.booking.guest_phone).toBeNull();
      expect(result.booking.total_amount).toBeNull();
    }
  });

  it("new booking appears in the active list immediately (optimistic-equivalent)", () => {
    demoCreate(
      mk({ roomId: "demo-room-garden", guestName: "Bright New", checkIn: addDays(today, 5), checkOut: addDays(today, 6) }),
    );
    expect(demoLoad().bookings.some((b) => b.guest_name === "Bright New")).toBe(true);
  });
});

describe("evaluateDemoCreate — pure decision (no sessionStorage)", () => {
  it("rejects an overlap without persisting", () => {
    const seed = seedStore(today);
    const result = evaluateDemoCreate(seed, mk({ roomId: "demo-room-sea", checkIn: today, checkOut: addDays(today, 1) }));
    expect(result.ok).toBe(false);
    // the seed list is unchanged (pure function)
    expect(seed.bookings).toHaveLength(3);
  });
});
