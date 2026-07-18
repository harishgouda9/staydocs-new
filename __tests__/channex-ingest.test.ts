/**
 * CX4 ingest — the spec'd behaviors (docs/09 CX4): replay dedupe, exactly-once
 * adoption, conflict parked + still acked, cancel frees nights, a modify that
 * can't fit leaves the original untouched, secret rejection, and a different
 * OTA's iCal booking never adopted or disturbed. The whole flow runs against an
 * in-memory IngestStore whose insert/move mimic the no_double_booking exclusion
 * constraint, plus a fake Channex api that records acks.
 */
import { describe, it, expect, vi } from "vitest";
import { rangesOverlap } from "@/lib/availability";
import type { ChannexBookingRevision } from "@/lib/channex/client";
import {
  mapOtaSource,
  normalizeRevision,
  verifyWebhookSecret,
  type IngestDeps,
  type IngestStore,
  type RoomTypeRef,
  type StoredBooking,
} from "@/lib/channex/ingest";
import { handleWebhookEvent, ingestBookingRevision } from "@/lib/channex/ingest-run";

// ── Fakes ────────────────────────────────────────────────────────────────────

const seeded = (over: Partial<StoredBooking> = {}): StoredBooking => ({
  id: "seed-1",
  room_id: "r1",
  check_in: "2026-08-10",
  check_out: "2026-08-12",
  status: "confirmed",
  source: "booking",
  channel_reservation_id: null,
  ...over,
});

function makeStore(seed: { bookings?: StoredBooking[]; roomTypes?: RoomTypeRef[] } = {}) {
  let nextId = 100;
  const bookings: StoredBooking[] = [...(seed.bookings ?? [])];
  const roomTypes = seed.roomTypes ?? [{ channexRoomTypeId: "crt-1", roomIds: ["r1", "r2"] }];
  const revisions = new Map<string, { outcome: string; bookingId: string | null }>();
  const conflicts: Array<{ incomingUid: string; conflictingBookingId: string | null }> = [];
  const notifications: Array<{ type: string; title: string }> = [];
  const enqueued: Array<{ dateFrom: string; dateTo: string; roomTypeId: string | null }> = [];
  let kicks = 0;

  // The in-memory stand-in for the exclusion constraint (half-open overlap).
  const clash = (roomId: string, cin: string, cout: string, excludeId?: string) =>
    bookings.some(
      (b) =>
        b.room_id === roomId &&
        b.status !== "cancelled" &&
        b.id !== excludeId &&
        rangesOverlap(cin, cout, b.check_in, b.check_out),
    );

  const store: IngestStore = {
    async connectionProperty(id) {
      return id === "cx-prop-1" ? "p1" : null;
    },
    async beginRevision(row) {
      if (revisions.has(row.revisionId)) return "duplicate";
      revisions.set(row.revisionId, { outcome: "received", bookingId: null });
      return "inserted";
    },
    async finishRevision(id, outcome, bookingId) {
      const r = revisions.get(id);
      if (r) {
        r.outcome = outcome;
        r.bookingId = bookingId;
      }
    },
    async roomTypes() {
      return roomTypes;
    },
    async bookingsInRooms(roomIds) {
      return bookings.filter((b) => roomIds.includes(b.room_id) && b.status !== "cancelled");
    },
    async bookingsByKeyPrefix(_pid, prefix) {
      return bookings.filter(
        (b) => b.status !== "cancelled" && (b.channel_reservation_id ?? "").startsWith(prefix),
      );
    },
    async adoptionCandidates(_pid, source, cin, cout) {
      return bookings.filter(
        (b) =>
          b.status !== "cancelled" &&
          b.source === source &&
          b.check_in === cin &&
          b.check_out === cout &&
          (b.channel_reservation_id ?? "").startsWith(`${source}:`),
      );
    },
    async adoptBooking(id, newKey) {
      const b = bookings.find((x) => x.id === id);
      if (!b) return false;
      b.channel_reservation_id = newKey;
      return true;
    },
    async insertBooking(row) {
      if (clash(row.roomId, row.checkIn, row.checkOut)) return { ok: false, exclusion: true };
      const id = `b${nextId++}`;
      bookings.push({
        id,
        room_id: row.roomId,
        check_in: row.checkIn,
        check_out: row.checkOut,
        status: "confirmed",
        source: row.source,
        channel_reservation_id: row.channelReservationId,
      });
      return { ok: true, id };
    },
    async moveBooking(id, patch) {
      const b = bookings.find((x) => x.id === id);
      if (!b) return { ok: false, exclusion: false };
      if (clash(patch.roomId, patch.checkIn, patch.checkOut, id)) {
        return { ok: false, exclusion: true };
      }
      b.room_id = patch.roomId;
      b.check_in = patch.checkIn;
      b.check_out = patch.checkOut;
      return { ok: true };
    },
    async cancelBooking(id) {
      const b = bookings.find((x) => x.id === id);
      if (!b || b.status === "cancelled") return false;
      b.status = "cancelled";
      return true;
    },
    async hasOpenConflict(_pid, uid) {
      return conflicts.some((c) => c.incomingUid === uid);
    },
    async insertConflict(row) {
      conflicts.push({ incomingUid: row.incomingUid, conflictingBookingId: row.conflictingBookingId });
    },
    async ownerId() {
      return "owner-1";
    },
    async notify(input) {
      notifications.push({ type: input.type, title: input.title });
    },
    async enqueueAvailability(_pid, dateFrom, dateTo, roomTypeId) {
      enqueued.push({ dateFrom, dateTo, roomTypeId });
    },
    async kickOutbox() {
      kicks += 1;
    },
  };
  return { store, bookings, revisions, conflicts, notifications, enqueued, kicks: () => kicks };
}

function makeApi(fixtures: Record<string, ChannexBookingRevision>) {
  const acked: string[] = [];
  const api: IngestDeps["api"] = {
    async getBookingRevision(id) {
      const data = fixtures[id];
      if (!data) throw new Error("revision not found");
      return { data };
    },
    async ackBookingRevision(id) {
      acked.push(id);
      return { meta: { message: "acked" } };
    },
  };
  return { api, acked };
}

function rev(over: Record<string, unknown> = {}, id = "rev-1"): ChannexBookingRevision {
  return {
    id,
    attributes: {
      booking_id: "CBK-1",
      property_id: "cx-prop-1",
      status: "new",
      ota_name: "Booking.com",
      arrival_date: "2026-08-10",
      departure_date: "2026-08-12",
      customer: { name: "Asha", surname: "Rao", phone: "+919812345678" },
      amount: "3600.00",
      occupancy: { adults: 2, children: 0 },
      rooms: [
        { room_type_id: "crt-1", checkin_date: "2026-08-10", checkout_date: "2026-08-12" },
      ],
      ...over,
    },
  };
}

function deps(store: IngestStore, api: IngestDeps["api"]): IngestDeps {
  return { store, api, warn: vi.fn() };
}

// ── Secret verification ──────────────────────────────────────────────────────

describe("verifyWebhookSecret — constant-time shared-secret check", () => {
  it("accepts only the exact secret", () => {
    expect(verifyWebhookSecret("s3cret", "s3cret")).toBe(true);
    expect(verifyWebhookSecret("wrong", "s3cret")).toBe(false);
    expect(verifyWebhookSecret("s3cret-longer", "s3cret")).toBe(false);
    expect(verifyWebhookSecret("", "s3cret")).toBe(false);
    expect(verifyWebhookSecret(null, "s3cret")).toBe(false);
  });

  it("never accepts when the server secret is unset", () => {
    expect(verifyWebhookSecret("anything", undefined)).toBe(false);
    expect(verifyWebhookSecret("", undefined)).toBe(false);
  });
});

// ── Normalization ────────────────────────────────────────────────────────────

describe("mapOtaSource — Channex ota_name → booking_source", () => {
  it("maps the launch OTAs and their spellings", () => {
    expect(mapOtaSource("Booking.com")).toBe("booking");
    expect(mapOtaSource("BookingCom")).toBe("booking");
    expect(mapOtaSource("Airbnb")).toBe("airbnb");
    expect(mapOtaSource("Agoda")).toBe("agoda");
    expect(mapOtaSource("MakeMyTrip")).toBe("mmt");
    expect(mapOtaSource("Goibibo")).toBe("mmt");
  });
  it("returns null for unknown or empty names", () => {
    expect(mapOtaSource("SomeNewOta")).toBeNull();
    expect(mapOtaSource("")).toBeNull();
    expect(mapOtaSource(null)).toBeNull();
  });
});

describe("normalizeRevision — flatten a pulled revision", () => {
  it("reads a JSON:API shaped revision", () => {
    const n = normalizeRevision(rev());
    expect(n).not.toBeNull();
    expect(n!.revisionId).toBe("rev-1");
    expect(n!.channexBookingId).toBe("CBK-1");
    expect(n!.kind).toBe("new");
    expect(n!.source).toBe("booking");
    expect(n!.guestName).toBe("Asha Rao");
    expect(n!.totalGuests).toBe(2);
    expect(n!.totalAmount).toBe(3600);
    expect(n!.stays).toEqual([
      {
        key: "channex:CBK-1",
        channexRoomTypeId: "crt-1",
        checkIn: "2026-08-10",
        checkOut: "2026-08-12",
      },
    ]);
  });

  it("reads a flat revision and rejects one without ids", () => {
    const flat = normalizeRevision({
      id: "rev-9",
      booking_id: "CBK-9",
      property_id: "cx-prop-1",
      status: "cancelled",
      ota_name: "Airbnb",
    });
    expect(flat).not.toBeNull();
    expect(flat!.kind).toBe("cancelled");
    expect(flat!.stays).toEqual([]); // a cancel needs no stays — key prefix is enough
    expect(normalizeRevision({ id: "rev-x" })).toBeNull();
  });
});

// ── The ingest flow ──────────────────────────────────────────────────────────

describe("ingest — a new OTA booking lands through the checked write path", () => {
  it("places, inserts, notifies, enqueues the span, kicks the outbox, acks", async () => {
    const world = makeStore();
    const { api, acked } = makeApi({ "rev-1": rev() });

    const res = await ingestBookingRevision("rev-1", deps(world.store, api));

    expect(res.outcome).toBe("applied");
    expect(world.bookings).toHaveLength(1);
    expect(world.bookings[0]).toMatchObject({
      room_id: "r1",
      source: "booking",
      status: "confirmed",
      channel_reservation_id: "channex:CBK-1",
    });
    expect(world.enqueued).toEqual([
      { dateFrom: "2026-08-10", dateTo: "2026-08-11", roomTypeId: "crt-1" }, // nights, inclusive
    ]);
    expect(world.kicks()).toBe(1);
    expect(world.notifications).toContainEqual({ type: "booking_new", title: "New booking added" });
    expect(world.revisions.get("rev-1")).toMatchObject({ outcome: "applied" });
    expect(acked).toEqual(["rev-1"]);
  });
});

describe("ingest — replay dedupe (the PK makes a re-delivered webhook a no-op)", () => {
  it("the second identical revision changes nothing but still re-acks", async () => {
    const world = makeStore();
    const { api, acked } = makeApi({ "rev-1": rev() });
    const d = deps(world.store, api);

    await ingestBookingRevision("rev-1", d);
    const replay = await ingestBookingRevision("rev-1", d);

    expect(replay.outcome).toBe("duplicate");
    expect(world.bookings).toHaveLength(1);
    expect(world.revisions.get("rev-1")).toMatchObject({ outcome: "applied" });
    expect(acked).toEqual(["rev-1", "rev-1"]); // re-ack covers a lost first ack
  });
});

describe("ingest — switchover adoption (dedupe across engines)", () => {
  it("adopts the exact-match iCal booking exactly once, keeping its room", async () => {
    const world = makeStore({
      bookings: [seeded({ id: "seed-ical", channel_reservation_id: "booking:UID-9" })],
    });
    const { api, acked } = makeApi({ "rev-1": rev() });
    const d = deps(world.store, api);

    const res = await ingestBookingRevision("rev-1", d);

    expect(res.outcome).toBe("adopted");
    expect(res.bookingId).toBe("seed-ical");
    expect(world.bookings).toHaveLength(1); // adopted, never duplicated
    expect(world.bookings[0]).toMatchObject({
      id: "seed-ical",
      room_id: "r1", // the room assignment is kept
      channel_reservation_id: "channex:CBK-1",
    });
    expect(world.enqueued).toHaveLength(0); // occupancy unchanged — nothing to push
    expect(acked).toEqual(["rev-1"]);

    // The second identical revision is a replay no-op.
    const replay = await ingestBookingRevision("rev-1", d);
    expect(replay.outcome).toBe("duplicate");
    expect(world.bookings).toHaveLength(1);
  });

  it("never adopts or disturbs an iCal booking imported for a DIFFERENT OTA", async () => {
    const world = makeStore({
      bookings: [
        seeded({ id: "seed-airbnb", source: "airbnb", channel_reservation_id: "airbnb:UID-7" }),
      ],
    });
    const { api } = makeApi({ "rev-1": rev() }); // a Booking.com revision, same dates

    const res = await ingestBookingRevision("rev-1", deps(world.store, api));

    expect(res.outcome).toBe("applied");
    expect(world.bookings).toHaveLength(2); // a normal insert, no adoption
    const airbnb = world.bookings.find((b) => b.id === "seed-airbnb")!;
    expect(airbnb).toMatchObject({
      room_id: "r1",
      status: "confirmed",
      channel_reservation_id: "airbnb:UID-7", // untouched
    });
    const inserted = world.bookings.find((b) => b.id !== "seed-airbnb")!;
    expect(inserted).toMatchObject({ room_id: "r2", channel_reservation_id: "channex:CBK-1" });
  });
});

describe("ingest — the overbooking case is parked, pushed, and still acked", () => {
  it("no free room → sync_conflicts + notification + availability push + ack", async () => {
    const world = makeStore({
      roomTypes: [{ channexRoomTypeId: "crt-1", roomIds: ["r1"] }],
      bookings: [seeded({ id: "walkin-1", source: "walk_in" })], // r1 taken those nights
    });
    const { api, acked } = makeApi({ "rev-1": rev() });

    const res = await ingestBookingRevision("rev-1", deps(world.store, api));

    expect(res.outcome).toBe("conflict");
    expect(world.bookings).toHaveLength(1); // nothing inserted, nothing corrupted
    expect(world.conflicts).toEqual([
      { incomingUid: "channex:CBK-1", conflictingBookingId: "walkin-1" },
    ]);
    expect(world.notifications).toContainEqual({
      type: "sync_error",
      title: "Sync conflict — resolve",
    });
    // The recompute push lands availability 0 for those nights on the OTA side.
    expect(world.enqueued).toEqual([
      { dateFrom: "2026-08-10", dateTo: "2026-08-11", roomTypeId: "crt-1" },
    ]);
    expect(world.revisions.get("rev-1")).toMatchObject({ outcome: "conflict" });
    expect(acked).toEqual(["rev-1"]); // parked, not lost — and always acked
  });

  it("a booking for an unknown room category parks with the room-group alert", async () => {
    const world = makeStore();
    const { api, acked } = makeApi({
      "rev-1": rev({ rooms: [{ room_type_id: "crt-unknown" }] }),
    });

    const res = await ingestBookingRevision("rev-1", deps(world.store, api));

    expect(res.outcome).toBe("conflict");
    expect(world.bookings).toHaveLength(0);
    expect(world.conflicts).toHaveLength(1);
    expect(world.notifications).toContainEqual({
      type: "sync_error",
      title: "Booking needs a room group",
    });
    expect(acked).toEqual(["rev-1"]);
  });
});

describe("ingest — modified", () => {
  it("a modify that cannot fit leaves the original booking untouched", async () => {
    const world = makeStore({
      bookings: [
        seeded({ id: "seed-cx", channel_reservation_id: "channex:CBK-1" }),
        seeded({ id: "block-1", source: "walk_in", room_id: "r1", check_in: "2026-08-20", check_out: "2026-08-22" }),
        seeded({ id: "block-2", source: "walk_in", room_id: "r2", check_in: "2026-08-20", check_out: "2026-08-22" }),
      ],
    });
    const { api, acked } = makeApi({
      "rev-2": rev(
        {
          status: "modified",
          rooms: [
            { room_type_id: "crt-1", checkin_date: "2026-08-20", checkout_date: "2026-08-22" },
          ],
        },
        "rev-2",
      ),
    });

    const res = await ingestBookingRevision("rev-2", deps(world.store, api));

    expect(res.outcome).toBe("conflict");
    const original = world.bookings.find((b) => b.id === "seed-cx")!;
    expect(original).toMatchObject({
      room_id: "r1",
      check_in: "2026-08-10", // the OLD state, exactly as it was
      check_out: "2026-08-12",
      status: "confirmed",
    });
    expect(world.conflicts).toHaveLength(1);
    expect(acked).toEqual(["rev-2"]);
  });

  it("a modify that fits moves the stay and pushes both spans", async () => {
    const world = makeStore({
      bookings: [seeded({ id: "seed-cx", channel_reservation_id: "channex:CBK-1" })],
    });
    const { api } = makeApi({
      "rev-2": rev(
        {
          status: "modified",
          rooms: [
            { room_type_id: "crt-1", checkin_date: "2026-08-15", checkout_date: "2026-08-18" },
          ],
        },
        "rev-2",
      ),
    });

    const res = await ingestBookingRevision("rev-2", deps(world.store, api));

    expect(res.outcome).toBe("applied");
    expect(world.bookings[0]).toMatchObject({
      room_id: "r1", // kept — the current room still fits
      check_in: "2026-08-15",
      check_out: "2026-08-18",
    });
    expect(world.enqueued).toEqual([
      { dateFrom: "2026-08-10", dateTo: "2026-08-11", roomTypeId: "crt-1" }, // old span
      { dateFrom: "2026-08-15", dateTo: "2026-08-17", roomTypeId: "crt-1" }, // new span
    ]);
  });
});

describe("ingest — cancelled frees the nights", () => {
  it("cancels by key (a status change, never a delete) and pushes the span", async () => {
    const world = makeStore({
      bookings: [seeded({ id: "seed-cx", channel_reservation_id: "channex:CBK-1" })],
    });
    const { api, acked } = makeApi({
      "rev-3": rev({ status: "cancelled" }, "rev-3"),
    });

    const res = await ingestBookingRevision("rev-3", deps(world.store, api));

    expect(res.outcome).toBe("applied");
    expect(world.bookings[0].status).toBe("cancelled");
    expect(world.enqueued).toEqual([
      { dateFrom: "2026-08-10", dateTo: "2026-08-11", roomTypeId: "crt-1" },
    ]);
    expect(world.kicks()).toBe(1);
    expect(acked).toEqual(["rev-3"]);
  });
});

// ── Event dispatch ───────────────────────────────────────────────────────────

describe("handleWebhookEvent — booking events route by payload revision id", () => {
  it("ingests the revision a booking event points at", async () => {
    const world = makeStore();
    const { api, acked } = makeApi({ "rev-1": rev() });

    await handleWebhookEvent(
      { event: "booking", payload: { revision_id: "rev-1" } },
      deps(world.store, api),
    );

    expect(world.bookings).toHaveLength(1);
    expect(acked).toEqual(["rev-1"]);
  });

  it("warns and does nothing when the revision id is missing", async () => {
    const world = makeStore();
    const { api, acked } = makeApi({});
    const d = deps(world.store, api);

    await handleWebhookEvent({ event: "booking", payload: {} }, d);

    expect(world.bookings).toHaveLength(0);
    expect(acked).toEqual([]);
    expect(d.warn).toHaveBeenCalled();
  });
});
