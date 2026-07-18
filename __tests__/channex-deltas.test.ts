import { describe, it, expect } from "vitest";
import {
  bookingEditDeltas,
  nightSpan,
  pushBookingDeltas,
  pushOverrideDeltas,
  pushRoomDelta,
  type DeltaStore,
  type RoomAriContext,
} from "@/lib/channex/deltas";
import { coalesceOutbox, type OutboxRow } from "@/lib/channex/outbox";
import type { EnqueueAriInput } from "@/lib/channex/outbox";
import { FULL_SYNC_DAYS } from "@/lib/channex/sync";
import { addDays } from "@/lib/utils";

/** In-memory DeltaStore: contexts by roomId + a log of every enqueued row. */
function fakeStore(contexts: Record<string, RoomAriContext>) {
  const enqueued: EnqueueAriInput[] = [];
  const store: DeltaStore = {
    async roomContext(roomId) {
      return contexts[roomId] ?? null;
    },
    async enqueue(input) {
      enqueued.push(input);
    },
  };
  return { store, enqueued };
}

const connected: RoomAriContext = {
  propertyId: "p1",
  connected: true,
  channexRoomTypeId: "rt-1",
};

describe("nightSpan — inclusive ARI nights from a half-open stay", () => {
  it("[check_in .. check_out − 1]", () => {
    expect(nightSpan("2026-08-10", "2026-08-12")).toEqual({
      dateFrom: "2026-08-10",
      dateTo: "2026-08-11",
    });
  });

  it("a one-night stay is a single date", () => {
    expect(nightSpan("2026-08-10", "2026-08-11")).toEqual({
      dateFrom: "2026-08-10",
      dateTo: "2026-08-10",
    });
  });
});

describe("bookingEditDeltas — an edit produces BOTH spans", () => {
  it("date change → old span and new span", () => {
    const deltas = bookingEditDeltas(
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
      { roomId: "r1", checkIn: "2026-08-20", checkOut: "2026-08-22" },
    );
    expect(deltas).toHaveLength(2);
    expect(deltas[0]).toMatchObject({ checkIn: "2026-08-10", checkOut: "2026-08-12" });
    expect(deltas[1]).toMatchObject({ checkIn: "2026-08-20", checkOut: "2026-08-22" });
  });

  it("room move with same dates → both rooms' spans", () => {
    const deltas = bookingEditDeltas(
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
      { roomId: "r2", checkIn: "2026-08-10", checkOut: "2026-08-12" },
    );
    expect(deltas.map((d) => d.roomId)).toEqual(["r1", "r2"]);
  });

  it("details-only edit (same room, same dates) → no deltas", () => {
    const stay = { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" };
    expect(bookingEditDeltas(stay, { ...stay })).toEqual([]);
  });
});

describe("pushBookingDeltas — the CX5 write-path enqueue", () => {
  it("an edited booking enqueues BOTH date spans", async () => {
    const { store, enqueued } = fakeStore({ r1: connected });
    const touched = await pushBookingDeltas(
      store,
      bookingEditDeltas(
        { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
        { roomId: "r1", checkIn: "2026-08-20", checkOut: "2026-08-22" },
      ),
    );
    expect(touched).toEqual(["p1"]);
    expect(enqueued).toEqual([
      expect.objectContaining({
        propertyId: "p1",
        kind: "availability",
        dateFrom: "2026-08-10",
        dateTo: "2026-08-11",
        channexRoomTypeId: "rt-1",
      }),
      expect.objectContaining({ dateFrom: "2026-08-20", dateTo: "2026-08-21" }),
    ]);
  });

  it("a booking on a NON-Channex property enqueues nothing", async () => {
    const { store, enqueued } = fakeStore({
      r1: { propertyId: "p1", connected: false, channexRoomTypeId: null },
    });
    const touched = await pushBookingDeltas(store, [
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
    ]);
    expect(touched).toEqual([]);
    expect(enqueued).toEqual([]);
  });

  it("a room outside every live synced category enqueues nothing", async () => {
    const { store, enqueued } = fakeStore({
      r1: { propertyId: "p1", connected: true, channexRoomTypeId: null },
    });
    await pushBookingDeltas(store, [
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
    ]);
    expect(enqueued).toEqual([]);
  });

  it("multiple changes batch into ONE availability call (one kick, one coalesced span)", async () => {
    const { store, enqueued } = fakeStore({ r1: connected, r2: connected });
    const touched = await pushBookingDeltas(store, [
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
      { roomId: "r2", checkIn: "2026-08-15", checkOut: "2026-08-18" },
      { roomId: "r1", checkIn: "2026-08-01", checkOut: "2026-08-03" },
    ]);
    // One property → the caller kicks processOutbox exactly once…
    expect(touched).toEqual(["p1"]);
    expect(enqueued).toHaveLength(3);
    // …and the outbox coalesces the three rows into ONE availability call.
    const rows: OutboxRow[] = enqueued.map((e, i) => ({
      id: i + 1,
      property_id: e.propertyId,
      kind: e.kind,
      date_from: e.dateFrom,
      date_to: e.dateTo,
      channex_room_type_id: e.channexRoomTypeId ?? null,
      status: "pending",
      attempts: 0,
      next_attempt_at: "2026-01-01T00:00:00Z",
    }));
    const plan = coalesceOutbox(rows);
    expect(plan.callCount).toBe(1);
    expect(plan.availability).toMatchObject({ dateFrom: "2026-08-01", dateTo: "2026-08-17" });
  });
});

describe("pushOverrideDeltas — block → availability, price → restrictions", () => {
  it("a price override enqueues kind 'restrictions'", async () => {
    const { store, enqueued } = fakeStore({ r1: connected });
    await pushOverrideDeltas(store, "r1", ["2026-08-12", "2026-08-10", "2026-08-11"], {
      blockChanged: false,
      priceChanged: true,
    });
    expect(enqueued).toEqual([
      expect.objectContaining({
        kind: "restrictions",
        dateFrom: "2026-08-10",
        dateTo: "2026-08-12",
        channexRoomTypeId: "rt-1",
      }),
    ]);
  });

  it("a block enqueues kind 'availability'; a combined save enqueues both", async () => {
    const { store, enqueued } = fakeStore({ r1: connected });
    await pushOverrideDeltas(store, "r1", ["2026-08-10"], {
      blockChanged: true,
      priceChanged: true,
    });
    expect(enqueued.map((e) => e.kind)).toEqual(["availability", "restrictions"]);
  });

  it("no changes, or a NON-Channex property → nothing", async () => {
    const { store, enqueued } = fakeStore({
      r1: { propertyId: "p1", connected: false, channexRoomTypeId: null },
    });
    await pushOverrideDeltas(store, "r1", ["2026-08-10"], {
      blockChanged: true,
      priceChanged: false,
    });
    const { store: s2, enqueued: e2 } = fakeStore({ r1: connected });
    await pushOverrideDeltas(s2, "r1", ["2026-08-10"], {
      blockChanged: false,
      priceChanged: false,
    });
    expect(enqueued).toEqual([]);
    expect(e2).toEqual([]);
  });
});

describe("pushRoomDelta — a synced room's edit re-projects the full horizon", () => {
  it("enqueues one availability span of FULL_SYNC_DAYS", async () => {
    const { store, enqueued } = fakeStore({ r1: connected });
    const touched = await pushRoomDelta(store, "r1", "2026-07-18");
    expect(touched).toEqual(["p1"]);
    expect(enqueued).toEqual([
      expect.objectContaining({
        kind: "availability",
        dateFrom: "2026-07-18",
        dateTo: addDays("2026-07-18", FULL_SYNC_DAYS - 1),
      }),
    ]);
  });

  it("skips an unsynced room", async () => {
    const { store, enqueued } = fakeStore({
      r1: { propertyId: "p1", connected: true, channexRoomTypeId: null },
    });
    expect(await pushRoomDelta(store, "r1", "2026-07-18")).toEqual([]);
    expect(enqueued).toEqual([]);
  });
});
