import { describe, it, expect, beforeEach } from "vitest";
import {
  demoCancel,
  demoCreate,
  demoLoad,
  demoLoadAll,
  demoMarkPaid,
  demoUpdate,
  evaluateDemoCreate,
  evaluateDemoUpdate,
  resetDemoStore,
  seedStore,
} from "@/lib/demo-store";
import { addDays, todayIST } from "@/lib/utils";
import type { BookingInput } from "@/lib/bookings";

const today = todayIST();

const mk = (over: Partial<BookingInput>): BookingInput => ({
  propertyId: "demo-property",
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
    // the seed list is unchanged (pure function). Seed grew from 3 to 5 in
    // Phase 5 (added one past + one cancelled booking for the B1 list filters).
    expect(seed.bookings).toHaveLength(5);
  });
});

describe("mark balance paid (B2)", () => {
  it("sets paid to the total so the balance becomes zero", () => {
    // Seed: Ravi Kumar (Garden) has a balance — total 5400, paid 2000.
    const ravi = demoLoadAll().bookings.find((b) => b.guest_name === "Ravi Kumar")!;
    expect(ravi.total_amount! - (ravi.paid_amount ?? 0)).toBeGreaterThan(0);

    const result = demoMarkPaid(ravi.id);
    expect(result.ok).toBe(true);

    const reloaded = demoLoadAll().bookings.find((b) => b.id === ravi.id)!;
    expect(reloaded.paid_amount).toBe(reloaded.total_amount);
  });

  it("never throws when the booking is gone", () => {
    const result = demoMarkPaid("does-not-exist");
    expect(result.ok).toBe(false);
  });
});

describe("edit re-runs the conflict path, excluding the booking itself (B2 edit)", () => {
  it("blocks an edit that moves a stay onto an occupied room+dates", () => {
    // Move Ravi (Garden) onto Sea View for today→+1, which Anita already holds.
    const seed = seedStore(today);
    const ravi = seed.bookings.find((b) => b.guest_name === "Ravi Kumar")!;
    const result = evaluateDemoUpdate(seed, {
      propertyId: "demo-property",
      id: ravi.id,
      roomId: "demo-room-sea",
      guestName: ravi.guest_name,
      checkIn: today,
      checkOut: addDays(today, 1),
      source: ravi.source,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe("ConflictError");
      expect(result.conflict?.guestName).toBe("Anita Desai");
    }
  });

  it("allows an edit into a free slot and persists it", () => {
    const ravi = demoLoadAll().bookings.find((b) => b.guest_name === "Ravi Kumar")!;
    const result = demoUpdate({
      propertyId: "demo-property",
      id: ravi.id,
      roomId: ravi.room_id,
      guestName: ravi.guest_name,
      checkIn: addDays(today, 20),
      checkOut: addDays(today, 22),
      source: ravi.source,
    });
    expect(result.ok).toBe(true);
    const reloaded = demoLoadAll().bookings.find((b) => b.id === ravi.id)!;
    expect(reloaded.check_in).toBe(addDays(today, 20));
  });

  it("does not self-conflict when editing a booking on its own dates", () => {
    const anita = demoLoadAll().bookings.find((b) => b.guest_name === "Anita Desai")!;
    const result = demoUpdate({
      propertyId: "demo-property",
      id: anita.id,
      roomId: anita.room_id,
      guestName: "Anita D",
      checkIn: anita.check_in,
      checkOut: anita.check_out,
      source: anita.source,
    });
    expect(result.ok).toBe(true);
  });
});

describe("cancel is a status change, never a delete (F1)", () => {
  it("keeps the row and flips its status to cancelled", () => {
    const before = demoLoadAll().bookings;
    const anita = before.find((b) => b.guest_name === "Anita Desai")!;

    demoCancel(anita.id);

    const after = demoLoadAll().bookings;
    expect(after).toHaveLength(before.length); // row not removed
    expect(after.find((b) => b.id === anita.id)!.status).toBe("cancelled");
    // ...and the active view (Today + conflict engine) no longer sees it.
    expect(demoLoad().bookings.some((b) => b.id === anita.id)).toBe(false);
  });
});
