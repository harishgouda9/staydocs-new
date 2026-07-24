/**
 * CX5 wiring tests — run the REAL server actions / iCal executor against a
 * scripted Supabase stub and assert the write paths call the Channex hooks
 * exactly when a write commits (and never when it is rejected — the
 * "rolled-back transaction enqueues nothing" certification requirement).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const state = { script: [] as Array<{ data?: unknown; error?: unknown }> };
  const next = () => {
    const r = state.script.shift();
    if (!r) throw new Error("supabase script exhausted — add a response");
    return { data: r.data ?? null, error: r.error ?? null };
  };
  const builder = () => {
    const b: Record<string, unknown> = {};
    const chain = [
      "select", "insert", "update", "delete", "upsert",
      "eq", "neq", "lt", "gt", "gte", "lte", "in",
      "order", "limit", "like", "contains", "not",
    ];
    for (const m of chain) b[m] = () => b;
    b.maybeSingle = async () => next();
    b.single = async () => next();
    // Awaiting a chain with no terminal (e.g. a bare update/delete) pops too.
    b.then = (onOk: (v: unknown) => unknown, onErr?: (e: unknown) => unknown) =>
      Promise.resolve(next()).then(onOk, onErr);
    return b;
  };
  return { state, client: { from: () => builder() } };
});

vi.mock("@/lib/supabase", () => ({
  getCurrentUser: async () => ({ id: "owner-1" }),
  getServerClient: async () => h.client,
  getServiceRoleClient: () => h.client,
}));
vi.mock("@/lib/tiers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  propertyTier: async () => "pro", // paid property → the per-property cap is skipped
}));
vi.mock("@/lib/channex/write-hooks", () => ({
  channexAfterBookingWrite: vi.fn(async () => {}),
  channexAfterOverrideWrite: vi.fn(async () => {}),
  channexAfterRoomWrite: vi.fn(async () => {}),
}));
vi.mock("@/lib/channex/deltas", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  pushDeltasAndKick: vi.fn(async () => {}),
}));
vi.mock("@/lib/ical/parse", () => ({
  fetchAndParseFeed: vi.fn(async () => [
    { uid: "ev-1", checkIn: "2027-03-10", checkOut: "2027-03-12", summary: "Reserved" },
  ]),
}));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn(async () => {}) }));
// Scope is proven by its own suite (property-guard.test.ts); here it would only
// add reads to the scripted client and obscure what these tests assert.
vi.mock("@/lib/property-guard", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  assertPropertyScope: async () => ({ ok: true }),
}));

import { createBooking, updateBooking, cancelBooking } from "@/lib/actions/bookings";
import { channexAfterBookingWrite } from "@/lib/channex/write-hooks";
import { pushDeltasAndKick } from "@/lib/channex/deltas";
import { syncChannel } from "@/lib/ical/sync";

const hookSpy = vi.mocked(channexAfterBookingWrite);
const icalSpy = vi.mocked(pushDeltasAndKick);

const input = {
  propertyId: "p1",
  roomId: "r1",
  guestName: "Guest",
  checkIn: "2026-08-10",
  checkOut: "2026-08-12",
  source: "direct" as const,
};

const insertedRow = {
  id: "b1",
  client_id: null,
  room_id: "r1",
  guest_name: "Guest",
  guest_phone: null,
  total_guests: null,
  check_in: "2026-08-10",
  check_out: "2026-08-12",
  total_amount: null,
  paid_amount: null,
  source: "direct",
  status: "confirmed",
  notes: null,
};

beforeEach(() => {
  h.state.script = [];
  hookSpy.mockClear();
  icalSpy.mockClear();
});

describe("booking actions call the CX5 hook only on a committed write", () => {
  it("createBooking success → enqueue hook fires with the stay", async () => {
    h.state.script = [
      { data: { id: "r1", name: "Room 1", property_id: "p1" } }, // rooms lookup
      { data: null }, // Layer 2 conflict re-check → free
      { data: insertedRow }, // insert
    ];
    const res = await createBooking(input);
    expect(res.ok).toBe(true);
    expect(hookSpy).toHaveBeenCalledExactlyOnceWith([
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
    ]);
  });

  it("a rejected insert (DB rollback — exclusion 23P01) enqueues nothing", async () => {
    h.state.script = [
      { data: { id: "r1", name: "Room 1", property_id: "p1" } },
      { data: null }, // Layer 2 sees it free…
      { data: null, error: { code: "23P01" } }, // …Layer 3 rolls the insert back
      { data: { id: "b9", room_id: "r1", guest_name: "Other", check_in: "2026-08-10", check_out: "2026-08-12", status: "confirmed" } },
    ];
    const res = await createBooking(input);
    expect(res.ok).toBe(false);
    expect(hookSpy).not.toHaveBeenCalled();
  });

  it("a Layer 2 conflict never reaches the insert — nothing enqueued", async () => {
    h.state.script = [
      { data: { id: "r1", name: "Room 1", property_id: "p1" } },
      { data: { id: "b9", room_id: "r1", guest_name: "Other", check_in: "2026-08-10", check_out: "2026-08-12", status: "confirmed" } },
    ];
    const res = await createBooking(input);
    expect(res.ok).toBe(false);
    expect(hookSpy).not.toHaveBeenCalled();
  });

  it("updateBooking success → hook receives BOTH date spans", async () => {
    h.state.script = [
      { data: { id: "r1", name: "Room 1", property_id: "p1" } }, // rooms lookup
      { data: { room_id: "r1", check_in: "2026-08-10", check_out: "2026-08-12" } }, // pre-edit row
      { data: null }, // conflict re-check
      { data: { ...insertedRow, check_in: "2026-08-20", check_out: "2026-08-22" } }, // update
    ];
    const res = await updateBooking({ ...input, id: "b1", checkIn: "2026-08-20", checkOut: "2026-08-22" });
    expect(res.ok).toBe(true);
    expect(hookSpy).toHaveBeenCalledExactlyOnceWith([
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
      { roomId: "r1", checkIn: "2026-08-20", checkOut: "2026-08-22" },
    ]);
  });

  it("cancelBooking success → hook receives the freed span", async () => {
    h.state.script = [
      { data: insertedRow }, // the cancel update returns the row
      { data: { name: "Room 1" } }, // fetchRoomName
    ];
    const res = await cancelBooking("p1", "b1");
    expect(res.ok).toBe(true);
    expect(hookSpy).toHaveBeenCalledExactlyOnceWith([
      { roomId: "r1", checkIn: "2026-08-10", checkOut: "2026-08-12" },
    ]);
  });
});

describe("iCal executor hands applied imports to the Channex cross-engine push", () => {
  const channel = {
    id: "ch1",
    property_id: "p1",
    channel_type: "mmt",
    channel_name: "MMT",
    ical_url: "https://example.com/feed.ics",
    room_mapping: { mode: "room", room_ids: ["r1"] },
    auto_sync_enabled: true,
    sync_method: "ical",
    last_synced_at: null,
    sync_error: null,
  };

  it("an imported booking's span reaches pushDeltasAndKick (the store then decides Channex-connected or not)", async () => {
    h.state.script = [
      { data: [{ id: "r1", property_id: "p1" }] }, // Layer 3: mapped rooms are in this property
      { data: [] }, // existing bookings in mapped rooms
      { data: { owner_id: "owner-1" } }, // fetchOwnerId
      { data: { id: "b-new" } }, // insertImported
      { data: null }, // channels last_synced_at stamp
    ];
    const res = await syncChannel(
      h.client as never,
      channel as never,
    );
    expect(res.ok).toBe(true);
    expect(res.imported).toBe(1);
    expect(icalSpy).toHaveBeenCalledExactlyOnceWith([
      { roomId: "r1", checkIn: "2027-03-10", checkOut: "2027-03-12" },
    ]);
  });
});
