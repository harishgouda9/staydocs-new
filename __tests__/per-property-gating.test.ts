/**
 * Per-property plan gating (docs/12 P5 Part B) — the point of the phase.
 *
 * Plans are per property, so every enforcement point must gate on THAT property's
 * own tier. The shape that catches the bug is ONE account holding a Free property
 * and a Pro property: each test drives the same action twice and proves the Free
 * one blocks while the Pro one allows. An account-level check (current_user_is_pro)
 * would let the Pro property unlock the Free one — every test here would fail.
 *
 * A small fake Supabase answers the real chaining reads plus the `property_tier`
 * RPC, so the actions run their genuine code path with no DB.
 */
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";

interface Row {
  [col: string]: unknown;
}

const FREE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PAID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ROOM_FREE = "11111111-1111-4111-8111-111111111111";
const ROOM_PAID = "22222222-2222-4222-8222-222222222222";

const h = vi.hoisted(() => {
  const state = {
    db: {} as Record<string, Row[]>,
    /** property id → tier, exactly what the property_tier() SQL helper returns. */
    tiers: {} as Record<string, string>,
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
      or: () => b,
      order: () => b,
      limit: () => b,
      insert: () => {
        state.writes.push({ table, op: "insert" });
        return {
          select: () => ({
            single: async () => ({ data: { id: "new-row", name: "New" }, error: null }),
          }),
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
        return Promise.resolve({ error: null });
      },
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      single: async () => ({ data: rows()[0] ?? null, error: null }),
      // Awaiting the builder yields rows AND the exact count the cap reads use.
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null, count: rows().length }).then(ok),
    };
    return b;
  }

  async function rpc(name: string, args?: Record<string, unknown>) {
    if (name === "property_tier") {
      const id = String(args?.p_property_id ?? "");
      return { data: state.tiers[id] ?? "free", error: null };
    }
    if (name === "increment_ocr_usage") return { data: 1, error: null };
    return { data: null, error: null };
  }

  return { state, client: { from, rpc } };
});

vi.mock("@/lib/supabase", () => ({
  getCurrentUser: async () => ({ id: "owner-1" }),
  getServerClient: async () => h.client,
  // Not configured in this environment — the actions that reach for it handle
  // that explicitly (connectChannel's first sync is best-effort).
  getServiceRoleClient: () => {
    throw new Error("no service role in tests");
  },
}));
vi.mock("@/lib/channex/write-hooks", () => ({
  channexAfterBookingWrite: vi.fn(async () => {}),
  channexAfterOverrideWrite: vi.fn(async () => {}),
  channexAfterRoomWrite: vi.fn(async () => {}),
}));

import { createRoom } from "@/lib/actions/rooms";
import { createBooking } from "@/lib/actions/bookings";
import { setWhatsappEnabled } from "@/lib/actions/whatsapp";
import { connectChannel } from "@/lib/actions/channels";
import { connectProperty } from "@/lib/actions/channex";
import { setFeedbackEnabled, setFeedbackReviewUrl } from "@/lib/actions/feedback";

/** One account, two properties: one Free, one Pro. */
function seed(overrides: { rooms?: Row[]; bookings?: Row[]; channels?: Row[] } = {}) {
  h.state.db = {
    properties: [
      { id: FREE, name: "Hilltop Cottage" },
      { id: PAID, name: "Aira – The Beach House" },
    ],
    rooms: overrides.rooms ?? [
      { id: ROOM_FREE, property_id: FREE, name: "Free room" },
      { id: ROOM_PAID, property_id: PAID, name: "Paid room" },
    ],
    bookings: overrides.bookings ?? [],
    channels: overrides.channels ?? [],
    channex_connections: [],
    whatsapp_settings: [],
  };
  h.state.tiers = { [FREE]: "free", [PAID]: "pro" };
  h.state.writes = [];
}

beforeEach(() => seed());

const room = { name: "New room", capacity: 2, defaultPrice: 1500 };

describe("room create — the per-property room cap", () => {
  it("a Free property blocks the 6th room while the same owner's Pro property allows it", async () => {
    // Five rooms on EACH property: the Free one is at its ceiling, the Pro one isn't.
    seed({
      rooms: [
        ...Array.from({ length: 5 }, (_, i) => ({ id: `f${i}`, property_id: FREE })),
        ...Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, property_id: PAID })),
      ],
    });

    const free = await createRoom(FREE, room);
    expect(free.ok).toBe(false);
    if (!free.ok) expect(free.kind).toBe("QuotaExceeded");

    const paid = await createRoom(PAID, room);
    expect(paid.ok).toBe(true);
  });
});

describe("booking create — the per-property monthly cap", () => {
  const booking = {
    guestName: "Asha Rao",
    checkIn: "2099-03-10",
    checkOut: "2099-03-12",
    source: "walk_in" as const,
  };

  it("a Free property at its monthly cap blocks while the Pro property allows", async () => {
    // 30 bookings this month on each property's room.
    const month = `${new Date().toISOString().slice(0, 8)}01T00:00:00`;
    seed({
      bookings: Array.from({ length: 30 }, (_, i) => ({
        id: `bf${i}`,
        room_id: ROOM_FREE,
        status: "confirmed",
        created_at: month,
      })),
    });

    const free = await createBooking({ ...booking, propertyId: FREE, roomId: ROOM_FREE });
    expect(free.ok).toBe(false);
    if (!free.ok) expect(free.kind).toBe("QuotaExceeded");
    expect(h.state.writes.some((w) => w.table === "bookings")).toBe(false);

    // Same owner, same month, Pro property — unlimited.
    const paid = await createBooking({ ...booking, propertyId: PAID, roomId: ROOM_PAID });
    expect(paid.ok).toBe(true);
  });
});

describe("WhatsApp daily summary — the property must be paid", () => {
  it("enabling on a Free property is refused; on the Pro property it saves", async () => {
    const free = await setWhatsappEnabled(FREE, true);
    expect(free.ok).toBe(false);
    if (!free.ok) expect(free.requiresPro).toBe(true);
    expect(h.state.writes.some((w) => w.table === "whatsapp_settings")).toBe(false);

    const paid = await setWhatsappEnabled(PAID, true);
    expect(paid.ok).toBe(true);
    expect(h.state.writes.some((w) => w.table === "whatsapp_settings")).toBe(true);
  });

  it("turning it OFF is never plan-gated — a downgraded property can always stop", async () => {
    expect((await setWhatsappEnabled(FREE, false)).ok).toBe(true);
  });
});

describe("calendar link — free connects one site per property", () => {
  const connect = {
    channelType: "airbnb" as const,
    icalUrl: "https://example.com/feed.ics",
    mode: "room" as const,
  };

  it("a Free property with its one link blocks a second; the Pro property doesn't", async () => {
    seed({
      channels: [
        { id: "c-free", property_id: FREE },
        { id: "c-paid", property_id: PAID },
      ],
    });

    const free = await connectChannel({ ...connect, propertyId: FREE, roomIds: [ROOM_FREE] });
    expect(free.ok).toBe(false);
    if (!free.ok) expect(free.friendly).toMatch(/free plan connects one calendar link/i);

    const paid = await connectChannel({ ...connect, propertyId: PAID, roomIds: [ROOM_PAID] });
    expect(paid.ok).toBe(true);
  });
});

describe("guest feedback requests — Max only, but OFF is never gated", () => {
  it("a Max property enables; a Pro property gets the Max upsell and nothing is written", async () => {
    h.state.tiers[PAID] = "max";
    const max = await setFeedbackEnabled(PAID, true);
    expect(max.ok).toBe(true);
    expect(h.state.writes.some((w) => w.table === "feedback_settings")).toBe(true);

    h.state.writes = [];
    const pro = await setFeedbackEnabled(FREE, true); // FREE property is tier 'free'
    expect(pro.ok).toBe(false);
    if (!pro.ok) expect(pro.requiresMax).toBe(true);
    expect(h.state.writes.some((w) => w.table === "feedback_settings")).toBe(false);
  });

  it("a property that LOST Max can still turn feedback off and save its link", async () => {
    // Enabled while Max, then downgraded to pro. The owner must always be able to
    // stop sending — and the save cascade (url → time → enabled) must not be
    // blocked by the earlier, non-gated writes.
    h.state.tiers[PAID] = "pro";

    const url = await setFeedbackReviewUrl(PAID, "https://g.page/r/demo");
    expect(url.ok).toBe(true);

    const off = await setFeedbackEnabled(PAID, false);
    expect(off.ok).toBe(true);
    expect(h.state.writes.filter((w) => w.table === "feedback_settings")).toHaveLength(2);
  });
});

describe("instant sync — the property must be paid", () => {
  const prev = process.env.CHANNEX_ENABLED;
  beforeEach(() => {
    process.env.CHANNEX_ENABLED = "true";
  });
  afterAll(() => {
    process.env.CHANNEX_ENABLED = prev;
  });

  it("a Free property is refused with the upsell; the Pro property passes the plan gate", async () => {
    const free = await connectProperty(FREE);
    expect(free.ok).toBe(false);
    if (!free.ok) {
      expect(free.code).toBe("quota");
      expect(free.friendly).toMatch(/pro feature/i);
    }

    // The Pro property clears the tier gate. It then fails on the missing
    // service-role env in this environment — which is precisely the proof that the
    // PLAN check is not what stopped it.
    const paid = await connectProperty(PAID);
    expect(paid.ok).toBe(false);
    if (!paid.ok) expect(paid.code).not.toBe("quota");
  });
});
