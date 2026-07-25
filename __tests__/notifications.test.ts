import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Spy on the browser client so we can PROVE the demo path never reaches Supabase.
// (getBrowserClient throws on missing env even in real mode, and the reads catch
// it — so outcome alone can't distinguish "called" from "skipped"; the spy can.)
vi.mock("@/lib/supabase", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabase")>()),
  getBrowserClient: vi.fn(),
}));

import {
  shouldDedupe,
  groupNotifications,
  metaFor,
  createNotification,
  getRecent,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  resetDemoNotifications,
  type NotificationRow,
  type CreateNotificationInput,
} from "@/lib/notifications";
import { getBrowserClient, type TypedSupabaseClient } from "@/lib/supabase";
import { setDemoMode, clearDemoMode } from "@/lib/demo-mode";
import {
  demoBookingCapReached,
  evaluateDemoCreate,
  demoOcrCapReached,
  recordDemoScan,
  resetDemoScans,
  seedStore,
} from "@/lib/demo-store";
import { TIER_LIMITS } from "@/lib/tiers";
import { FREE_OCR_CAP } from "@/lib/ocr";
import { addDays, todayIST } from "@/lib/utils";
import type { ActiveBooking, BookingInput } from "@/lib/bookings";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const NOW = new Date("2026-06-11T06:30:00.000Z"); // 12:00 IST on 2026-06-11

beforeEach(() => {
  clearDemoMode();
  resetDemoNotifications();
  resetDemoScans();
  try {
    sessionStorage.clear();
  } catch {
    /* jsdom always has it; guard anyway */
  }
  vi.mocked(getBrowserClient).mockClear();
});

afterEach(() => vi.clearAllMocks());

// ── PURE: the 24h dedupe rule ─────────────────────────────────────────────────
describe("shouldDedupe — the 24h window (pure)", () => {
  const at = (msAgo: number) => ({ created_at: new Date(NOW.getTime() - msAgo).toISOString() });

  it("skips when a matching row exists within 24h", () => {
    expect(shouldDedupe([at(23 * HOUR)], NOW)).toBe(true);
  });

  it("allows when the only match is older than 24h", () => {
    expect(shouldDedupe([at(25 * HOUR)], NOW)).toBe(false);
  });

  it("allows when there are no prior rows", () => {
    expect(shouldDedupe([], NOW)).toBe(false);
  });

  it("skips when ANY prior row is within the window (mixed ages)", () => {
    expect(shouldDedupe([at(25 * HOUR), at(23 * HOUR)], NOW)).toBe(true);
  });

  it("ignores unparseable timestamps", () => {
    expect(shouldDedupe([{ created_at: "not-a-date" }], NOW)).toBe(false);
  });
});

// ── PURE: drawer grouping ─────────────────────────────────────────────────────
describe("groupNotifications — Today / Yesterday / This week / Earlier (pure, IST)", () => {
  const row = (id: string, daysAgo: number): NotificationRow => ({
    id,
    type: "booking_new",
    title: "t",
    body: null,
    related_entity_id: null,
    related_entity_type: null,
    read: false,
    created_at: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
  });

  it("buckets rows by IST day with correct boundaries", () => {
    const g = groupNotifications(
      [
        row("today", 0),
        row("yest", 1),
        row("wk-2", 2), // within last 7 days, before yesterday → this week
        row("wk-6", 6), // last day that still counts as this week
        row("old-7", 7), // exactly 7 days ago → earlier (week floor is exclusive)
        row("old-10", 10),
      ],
      NOW,
    );
    expect(g.today.map((r) => r.id)).toEqual(["today"]);
    expect(g.yesterday.map((r) => r.id)).toEqual(["yest"]);
    expect(g.thisWeek.map((r) => r.id)).toEqual(["wk-2", "wk-6"]);
    expect(g.earlier.map((r) => r.id)).toEqual(["old-7", "old-10"]);
  });

  it("preserves input order within a bucket (newest-first in, newest-first out)", () => {
    const g = groupNotifications([row("a", 0), row("b", 0)], NOW);
    expect(g.today.map((r) => r.id)).toEqual(["a", "b"]);
  });
});

// ── PURE: per-type presentation ───────────────────────────────────────────────
describe("metaFor — per-type icon + tone, neutral fallback (pure)", () => {
  it("maps known types to palette tones", () => {
    expect(metaFor("booking_new").tone).toBe("sage");
    expect(metaFor("payment_received").tone).toBe("sage");
    expect(metaFor("sync_error").tone).toBe("brick");
    expect(metaFor("whatsapp_failed").tone).toBe("brick");
    expect(metaFor("renewal_due").tone).toBe("amber");
  });

  it("falls back to a neutral default for an unknown type", () => {
    const m = metaFor("something_new_we_added_later");
    expect(m.tone).toBe("ink-2");
    expect(m.defaultTitle).toBe("Notification");
    expect(m.icon).toBeTruthy();
  });
});

// ── createNotification: the consolidated write dedupes within 24h ─────────────
describe("createNotification — single write point, 24h dedupe via the same rule", () => {
  function fakeClient(existing: { created_at: string }[]) {
    const insert = vi.fn(() => ({ error: null }));
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => builder,
      limit: () => Promise.resolve({ data: existing }),
      insert,
    };
    return {
      client: { from: () => builder } as unknown as TypedSupabaseClient,
      insert,
    };
  }
  const input: CreateNotificationInput = {
    ownerId: "owner-1",
    type: "sync_error",
    title: "Sync conflict — resolve",
    relatedEntityId: "conflict-1",
  };

  it("skips the insert when a same-keyed row exists within 24h", async () => {
    const { client, insert } = fakeClient([{ created_at: new Date(Date.now() - 23 * HOUR).toISOString() }]);
    const res = await createNotification(client, input);
    expect(res.created).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it("inserts when the prior same-keyed row is older than 24h", async () => {
    const { client, insert } = fakeClient([{ created_at: new Date(Date.now() - 25 * HOUR).toISOString() }]);
    const res = await createNotification(client, input);
    expect(res.created).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("inserts (no dedupe) when there is no related entity to key on", async () => {
    const { client, insert } = fakeClient([{ created_at: new Date().toISOString() }]);
    const res = await createNotification(client, { ...input, relatedEntityId: null });
    expect(res.created).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);
  });
});

// ── DEMO reads/writes: sessionStorage only, mark-read flips the count ─────────
describe("demo notifications — bell count + mark read (sessionStorage seed)", () => {
  it("the seed has unread items so the bell shows a count", async () => {
    setDemoMode();
    expect(await getUnreadCount()).toBe(2); // booking_new + payment_received unread
  });

  it("mark-all-read flips every row to read and zeroes the count", async () => {
    setDemoMode();
    await markAllAsRead();
    expect(await getUnreadCount()).toBe(0);
    const rows = await getRecent();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.read)).toBe(true);
  });

  it("mark-one-read only flips that row", async () => {
    setDemoMode();
    await markAsRead("demo-notif-payment");
    expect(await getUnreadCount()).toBe(1);
  });
});

// ── DEMO never touches the network ────────────────────────────────────────────
describe("demo mode makes NO network calls (Supabase never constructed)", () => {
  it("all four notification reads/writes skip getBrowserClient in demo", async () => {
    setDemoMode();
    await expect(
      (async () => {
        await getUnreadCount();
        await getRecent();
        await markAsRead("demo-notif-booking");
        await markAllAsRead();
      })(),
    ).resolves.not.toThrow();
    expect(vi.mocked(getBrowserClient)).not.toHaveBeenCalled();
  });

  it("contrast: OUTSIDE demo, the same read does reach for the browser client", async () => {
    clearDemoMode();
    await getUnreadCount(); // env is absent → caught → 0, but the client was reached for
    expect(vi.mocked(getBrowserClient)).toHaveBeenCalled();
  });
});

// ── DEMO limits open the upsell ───────────────────────────────────────────────
describe("demo limits — 30 bookings and 10 scans route to the upsell", () => {
  const mkBooking = (i: number, status: ActiveBooking["status"] = "confirmed"): ActiveBooking => ({
    id: `b-${i}`,
    client_id: null,
    room_id: "demo-room-sea",
    room_name: "Sea View",
    guest_name: `Guest ${i}`,
    guest_phone: null,
    total_guests: 2,
    check_in: addDays(todayIST(), i * 2 + 30),
    check_out: addDays(todayIST(), i * 2 + 31),
    total_amount: 2000,
    paid_amount: 0,
    source: "walk_in",
    status,
  });
  const many = (n: number) => Array.from({ length: n }, (_, i) => mkBooking(i));

  it("demoBookingCapReached is true at the limit, false below, and ignores cancelled", () => {
    expect(demoBookingCapReached(many(TIER_LIMITS.free.bookingsPerMonth))).toBe(true);
    expect(demoBookingCapReached(many(TIER_LIMITS.free.bookingsPerMonth - 1))).toBe(false);
    // cancelled rows don't count toward the cap
    const padded = [...many(TIER_LIMITS.free.bookingsPerMonth - 1), mkBooking(99, "cancelled"), mkBooking(100, "cancelled")];
    expect(demoBookingCapReached(padded)).toBe(false);
  });

  it("the 31st create returns QuotaExceeded (which the form turns into the upsell)", () => {
    const store = { rooms: seedStore().rooms, bookings: many(TIER_LIMITS.free.bookingsPerMonth), overrides: [] };
    const input: BookingInput = {
      propertyId: "demo-property",
      roomId: "demo-room-sea",
      guestName: "One Too Many",
      checkIn: addDays(todayIST(), 500),
      checkOut: addDays(todayIST(), 501),
      source: "walk_in",
    };
    const res = evaluateDemoCreate(store, input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("QuotaExceeded");
  });

  it("below the cap a create still succeeds", () => {
    const store = { rooms: seedStore().rooms, bookings: many(TIER_LIMITS.free.bookingsPerMonth - 1), overrides: [] };
    const input: BookingInput = {
      propertyId: "demo-property",
      roomId: "demo-room-sea",
      guestName: "Still Room",
      checkIn: addDays(todayIST(), 500),
      checkOut: addDays(todayIST(), 501),
      source: "walk_in",
    };
    expect(evaluateDemoCreate(store, input).ok).toBe(true);
  });

  it("the OCR scan counter caps at FREE_OCR_CAP", () => {
    expect(demoOcrCapReached()).toBe(false);
    for (let i = 0; i < FREE_OCR_CAP - 1; i++) recordDemoScan();
    expect(demoOcrCapReached()).toBe(false); // 9 used
    recordDemoScan(); // 10th
    expect(demoOcrCapReached()).toBe(true);
  });
});
