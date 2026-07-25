/**
 * Layer 2 + Layer 3 of the multi-property scope guarantee (docs/12 P3).
 *
 * The exclusion constraint already makes cross-property double-bookings
 * impossible. What these prove is the OTHER failure multi-property introduces:
 * a write that names property A while referencing a row of property B must be
 * refused with a ScopeError, and NOTHING may be written.
 *
 * A small fake Supabase resolves queries against an in-memory two-property
 * account, so the guard's real chaining reads run exactly as they do in
 * production — and every insert is recorded, so "nothing was written" is provable.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

interface Row {
  [col: string]: unknown;
}

const h = vi.hoisted(() => {
  const state = {
    db: {} as Record<string, Row[]>,
    writes: [] as Array<{ table: string; op: string }>,
  };

  function from(table: string) {
    const eqs: Array<[string, unknown]> = [];
    let ins: [string, unknown[]] | null = null;

    const rows = (): Row[] => {
      let out = state.db[table] ?? [];
      for (const [col, val] of eqs) out = out.filter((r) => r[col] === val);
      if (ins) out = out.filter((r) => ins![1].includes(r[ins![0]]));
      return out;
    };

    const b: Record<string, unknown> = {
      select: () => b,
      eq: (col: string, val: unknown) => {
        eqs.push([col, val]);
        return b;
      },
      in: (col: string, vals: unknown[]) => {
        ins = [col, vals];
        return b;
      },
      neq: () => b,
      lt: () => b,
      gt: () => b,
      gte: () => b,
      lte: () => b,
      order: () => b,
      limit: () => b,
      insert: () => {
        state.writes.push({ table, op: "insert" });
        return {
          select: () => ({ single: async () => ({ data: null, error: { message: "unreachable" } }) }),
        };
      },
      update: () => {
        state.writes.push({ table, op: "update" });
        return b;
      },
      delete: () => {
        state.writes.push({ table, op: "delete" });
        return b;
      },
      upsert: () => {
        state.writes.push({ table, op: "upsert" });
        return b;
      },
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      single: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok),
    };
    return b;
  }

  return { state, client: { from } };
});

vi.mock("@/lib/supabase", () => ({
  getCurrentUser: async () => ({ id: "owner-1" }),
  getServerClient: async () => h.client,
  getServiceRoleClient: () => h.client,
}));
// Paid, so the free-tier caps never short-circuit before the guard is reached.
vi.mock("@/lib/tiers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  propertyTier: async () => "pro",
}));
vi.mock("@/lib/channex/write-hooks", () => ({
  channexAfterBookingWrite: vi.fn(async () => {}),
  channexAfterOverrideWrite: vi.fn(async () => {}),
  channexAfterRoomWrite: vi.fn(async () => {}),
}));
vi.mock("@/lib/ical/parse", () => ({
  fetchAndParseFeed: vi.fn(async () => {
    throw new Error("the feed must never be fetched for a mis-scoped channel");
  }),
}));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn(async () => {}) }));

/** Real UUIDs: connectChannel's schema validates room ids before the guard runs. */
const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";

const PROPERTY_A = "55555555-5555-4555-8555-555555555555";
const PROPERTY_B = "66666666-6666-4666-8666-666666666666";

import { assertPropertyScope, roomsAllInProperty } from "@/lib/property-guard";
import { createBooking } from "@/lib/actions/bookings";
import { setDayOverrides } from "@/lib/actions/overrides";
import { connectChannel } from "@/lib/actions/channels";
import { createRoomTypeGroup } from "@/lib/actions/channex";
import { syncChannel } from "@/lib/ical/sync";
import { supabaseIngestStore } from "@/lib/channex/ingest-store";

/** Two properties on ONE account — the shape that makes wrong-property writes possible. */
function seed() {
  h.state.db = {
    properties: [{ id: "A" }, { id: "B" }],
    rooms: [
      { id: ROOM_A, property_id: "A", name: "Sea View" },
      { id: ROOM_B, property_id: "B", name: "Hill View" },
    ],
    bookings: [
      { id: "bookA", room_id: ROOM_A, check_in: "2026-08-10", check_out: "2026-08-12", status: "confirmed" },
      { id: "bookB", room_id: ROOM_B, check_in: "2026-08-10", check_out: "2026-08-12", status: "confirmed" },
    ],
    channels: [{ id: "chA", property_id: "A" }],
    day_overrides: [],
  };
  h.state.writes = [];
}

beforeEach(seed);

describe("assertPropertyScope — the chaining proof", () => {
  it("passes when the room really is in the property", async () => {
    expect(await assertPropertyScope(h.client as never, { propertyId: "A", roomId: ROOM_A })).toEqual({
      ok: true,
    });
  });

  it("refuses a room from another property", async () => {
    const result = await assertPropertyScope(h.client as never, { propertyId: "A", roomId: ROOM_B });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe("ScopeError");
      expect(result.friendly).toMatch(/different property/i);
    }
  });

  it("refuses a booking from another property", async () => {
    const result = await assertPropertyScope(h.client as never, { propertyId: "A", bookingId: "bookB" });
    expect(result.ok).toBe(false);
  });

  it("refuses a channel from another property", async () => {
    const result = await assertPropertyScope(h.client as never, { propertyId: "B", channelId: "chA" });
    expect(result.ok).toBe(false);
  });

  it("refuses a batch where ANY room is outside the property", async () => {
    expect((await assertPropertyScope(h.client as never, { propertyId: "A", roomIds: [ROOM_A] })).ok).toBe(true);
    expect(
      (await assertPropertyScope(h.client as never, { propertyId: "A", roomIds: [ROOM_A, ROOM_B] })).ok,
    ).toBe(false);
  });

  it("refuses a property that isn't visible, and a missing property id", async () => {
    expect((await assertPropertyScope(h.client as never, { propertyId: "ghost" })).ok).toBe(false);
    expect((await assertPropertyScope(h.client as never, { propertyId: "" })).ok).toBe(false);
  });

  it("refuses a room that does not exist at all (fails closed)", async () => {
    expect((await assertPropertyScope(h.client as never, { propertyId: "A", roomId: "ghost" })).ok).toBe(false);
  });
});

describe("a booking declared for property A but pointing at property B's room", () => {
  it("returns ScopeError and writes NOTHING", async () => {
    const result = await createBooking({
      propertyId: "A",
      roomId: ROOM_B, // belongs to B
      guestName: "Wrong Property",
      checkIn: "2027-03-10",
      checkOut: "2027-03-12",
      source: "walk_in",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe("ScopeError");
      expect(result.friendly).toMatch(/different property/i);
    }
    // The crux: the guard runs BEFORE any write, so nothing was inserted.
    expect(h.state.writes).toEqual([]);
  });

  it("blocks a block/price override on another property's room, writing nothing", async () => {
    const result = await setDayOverrides({
      propertyId: "A",
      roomId: ROOM_B,
      dates: ["2027-03-10"],
      isBlocked: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.kind).toBe("ScopeError");
    expect(h.state.writes).toEqual([]);
  });
});

describe("Layer 3 — a channel may only map rooms of its OWN property", () => {
  it("roomsAllInProperty is the shared predicate", () => {
    const rooms = [
      { id: ROOM_A, property_id: "A" },
      { id: ROOM_B, property_id: "B" },
    ];
    expect(roomsAllInProperty(rooms, [ROOM_A], "A")).toBe(true);
    expect(roomsAllInProperty(rooms, [ROOM_A, ROOM_B], "A")).toBe(false);
    expect(roomsAllInProperty(rooms, [], "A")).toBe(false);
    expect(roomsAllInProperty(rooms, ["ghost"], "A")).toBe(false);
  });

  it("is REJECTED at connect — nothing is saved", async () => {
    const result = await connectChannel({
      propertyId: "A",
      channelType: "airbnb",
      icalUrl: "https://example.com/feed.ics",
      mode: "room",
      roomIds: [ROOM_B], // another property's room
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.friendly).toMatch(/rooms in this property/i);
    expect(h.state.writes.some((w) => w.table === "channels" && w.op === "insert")).toBe(false);
  });

  it("is FLAGGED at sync — the feed is never even fetched", async () => {
    const drifted = {
      id: "chA",
      property_id: "A",
      channel_type: "airbnb",
      ical_url: "https://example.com/feed.ics",
      // Drifted mapping: points at property B's room.
      room_mapping: { mode: "room", room_ids: [ROOM_B] },
      sync_method: "ical",
      auto_sync_enabled: true,
      last_synced_at: null,
      sync_error: null,
    };

    const result = await syncChannel(h.client as never, drifted as never);

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/another property/i);
    expect(result.imported).toBe(0);
    // The error was recorded on the channel rather than silently importing into
    // the wrong room. (fetchAndParseFeed throws if reached — it must not be.)
    expect(h.state.writes.some((w) => w.table === "channels" && w.op === "update")).toBe(true);
    expect(h.state.writes.some((w) => w.table === "bookings")).toBe(false);
  });

  it("syncs normally when the mapping is in the right property", async () => {
    const fine = {
      id: "chA",
      property_id: "A",
      channel_type: "airbnb",
      ical_url: "https://example.com/feed.ics",
      room_mapping: { mode: "room", room_ids: [ROOM_A] },
      sync_method: "ical",
      auto_sync_enabled: true,
      last_synced_at: null,
      sync_error: null,
    };
    // The mapping check passes, so it proceeds to the feed — which our mock throws
    // on. Reaching the fetch at all is the assertion: scope did not block it.
    const result = await syncChannel(h.client as never, fine as never);
    expect(result.error).not.toMatch(/another property/i);
  });
});

describe("Layer 2 — a Channex room group may only be made of one property's rooms", () => {
  const prevEnabled = process.env.CHANNEX_ENABLED;
  beforeEach(() => {
    process.env.CHANNEX_ENABLED = "true";
    h.state.db.properties = [{ id: PROPERTY_A }, { id: PROPERTY_B }];
    h.state.db.rooms = [
      { id: ROOM_A, property_id: PROPERTY_A, name: "Sea View" },
      { id: ROOM_B, property_id: PROPERTY_B, name: "Hill View" },
    ];
    h.state.writes = [];
  });
  afterEach(() => {
    process.env.CHANNEX_ENABLED = prevEnabled;
  });

  it("is REJECTED before it reaches Channex or the database — nothing is saved", async () => {
    const result = await createRoomTypeGroup({
      propertyId: PROPERTY_A,
      name: "Deluxe Rooms",
      roomIds: [ROOM_B], // another property's room
      occupancy: 2,
      baseRate: 2500,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.friendly).toMatch(/one property/i);
    expect(h.state.writes.some((w) => w.table === "channex_room_types")).toBe(false);
  });
});

describe("Layer 3 — the Channex ingest path re-verifies room groups on every run", () => {
  it("drops a group whose rooms drifted outside the property, so it is never used to place a booking", async () => {
    h.state.db.rooms = [
      { id: ROOM_A, property_id: "A" },
      { id: ROOM_B, property_id: "B" }, // drifted out of A after the group was created
    ];
    h.state.db.channex_room_types = [
      { property_id: "A", channex_room_type_id: "crt-good", room_ids: [ROOM_A] },
      { property_id: "A", channex_room_type_id: "crt-drifted", room_ids: [ROOM_B] },
    ];

    const groups = await supabaseIngestStore(h.client as never).roomTypes("A");

    expect(groups).toEqual([{ channexRoomTypeId: "crt-good", roomIds: [ROOM_A] }]);
  });
});
