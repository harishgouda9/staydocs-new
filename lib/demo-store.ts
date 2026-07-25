/**
 * Demo store — the "Try without signing in" sales tool (03-APP-FLOW Flow E).
 * Seeded rooms + bookings live in localStorage (so a demo the owner builds
 * survives a reload and can be imported into a real account after they sign up);
 * demo NEVER touches Supabase and NEVER throws (02-TRD §7). The double-booking
 * block still works:
 * the same pure `findConflicts` is the authority here that the server is in real
 * mode, so an owner can watch a conflict get blocked in the demo.
 *
 * Seed dates are relative to today (IST) so the demo always looks current.
 */
import { findConflicts } from "./availability";
import {
  conflictResult,
  normalizeRoomInput,
  type ActiveBooking,
  type BookingActionResult,
  type BookingInput,
  type BookingsData,
  type DayOverride,
  type OverrideInput,
  type OverrideResult,
  type RoomActionResult,
  type RoomInput,
  type RoomRow,
} from "./bookings";
import type { BookingStatus } from "./database.types";
import { clearDemoMode } from "./demo-mode";
import { FREE_OCR_CAP } from "./ocr";
import { resetDemoNotifications } from "./notifications";
import { TIER_LIMITS, roomCapReached } from "./tiers";
import { addDays, todayIST } from "./utils";

const STORE_KEY = "sd_demo_store";
/** sessionStorage key for the demo OCR scan counter (cleared on demo exit). */
export const DEMO_OCR_KEY = "sd_demo_ocr_scans";

/**
 * PURE — has the demo already reached the free booking cap? Mirrors the real free
 * tier (TIER_LIMITS.free) but, unlike the server's per-month count, the demo counts
 * ALL non-cancelled bookings in the store (a session has no month rollover).
 * At the cap, demoCreate returns QuotaExceeded so the existing QuickAddForm upsell
 * opens (03-APP-FLOW Flow E demo limits).
 */
export function demoBookingCapReached(bookings: ActiveBooking[]): boolean {
  const active = bookings.filter((b) => b.status !== "cancelled").length;
  return active >= TIER_LIMITS.free.bookingsPerMonth;
}

interface DemoStore {
  rooms: RoomRow[];
  bookings: ActiveBooking[];
  overrides: DayOverride[];
}

function cryptoId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Build the seed fresh against today so the dates are always realistic. */
export function seedStore(today: string = todayIST()): DemoStore {
  const seaView: RoomRow = { id: "demo-room-sea", name: "Sea View", capacity: 2, default_price: 2500 };
  const garden: RoomRow = { id: "demo-room-garden", name: "Garden", capacity: 3, default_price: 1800 };

  const bookings: ActiveBooking[] = [
    // In-house over today — booking Sea View for today→tomorrow will conflict.
    booking(seaView, "Anita Desai", addDays(today, -1), addDays(today, 2), "direct", 5000, 5000, "confirmed",
      "Anniversary stay. Arrange fresh flowers and a cake in the room before check-in."),
    // Checks out today.
    booking(garden, "Meera Nair", addDays(today, -4), today, "airbnb", 7200, 7200),
    // Checks in today (adjacent to Meera — no overlap, half-open).
    booking(garden, "Ravi Kumar", today, addDays(today, 3), "walk_in", 5400, 2000, "confirmed",
      "Arriving late by the night train, around 11 pm. Keep the gate key ready."),
    // A past, checked-out stay — only the B1 list / "Past" filter shows it.
    booking(seaView, "Karan Mehta", addDays(today, -8), addDays(today, -5), "booking", 6000, 6000),
    // A cancelled booking — shown only under the "Cancelled" filter.
    booking(seaView, "Priya Shah", addDays(today, 4), addDays(today, 6), "direct", 4500, 0, "cancelled"),
  ];

  // One owner-blocked night so the calendar shows the blocked state in the demo.
  const overrides: DayOverride[] = [
    { id: cryptoId(), room_id: garden.id, date: addDays(today, 9), price_override: null, is_blocked: true, note: null },
  ];

  return { rooms: [seaView, garden], bookings, overrides };
}

function booking(
  room: RoomRow,
  guest: string,
  checkIn: string,
  checkOut: string,
  source: ActiveBooking["source"],
  total: number,
  paid: number,
  status: BookingStatus = "confirmed",
  notes: string | null = null,
): ActiveBooking {
  return {
    id: cryptoId(),
    client_id: null,
    room_id: room.id,
    room_name: room.name,
    guest_name: guest,
    guest_phone: null,
    total_guests: 2,
    check_in: checkIn,
    check_out: checkOut,
    total_amount: total,
    paid_amount: paid,
    source,
    status,
    notes,
    _demoSeed: true, // a sample row — excluded from the demo→account import
  };
}

function readStore(): DemoStore {
  if (typeof localStorage === "undefined") return seedStore();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoStore>;
      // Back-compat: an older session may predate `overrides`.
      return { rooms: parsed.rooms ?? [], bookings: parsed.bookings ?? [], overrides: parsed.overrides ?? [] };
    }
  } catch {
    // fall through to a fresh seed
  }
  const seeded = seedStore();
  writeStore(seeded);
  return seeded;
}

function writeStore(store: DemoStore): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // localStorage unavailable (private mode) — demo still works in-memory.
  }
}

/** Drop the demo data so the next read re-seeds (used on exit and in tests). */
export function resetDemoStore(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Bookings the owner ADDED during the demo (not the seeded samples) — the set
 * offered for import after they create a real account (Flow E export). Read from
 * localStorage so it survives the demo→account transition, and works even once
 * demo mode is off. Cancelled rows are excluded.
 */
export function userCreatedDemoBookings(): ActiveBooking[] {
  // Raw read (never seed) — a real user who never demoed must not get a demo
  // store written for them just by checking for importable bookings.
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<DemoStore>;
    return (parsed.bookings ?? []).filter((b) => !b._demoSeed && b.status !== "cancelled");
  } catch {
    return [];
  }
}

// ── Demo OCR scan counter (Flow E: 10 free scans) ─────────────────────────────

/** Current demo scan count from sessionStorage (0 if unset/unavailable). */
function readOcrCount(): number {
  if (typeof sessionStorage === "undefined") return 0;
  try {
    const n = Number(sessionStorage.getItem(DEMO_OCR_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeOcrCount(n: number): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(DEMO_OCR_KEY, String(n));
  } catch {
    // ignore (private mode) — demo still works in-memory for the session
  }
}

/** True once the demo has used its FREE_OCR_CAP scans (routes to the upsell). */
export function demoOcrCapReached(): boolean {
  return readOcrCount() >= FREE_OCR_CAP;
}

/** Record one successful demo scan. Returns the new count. */
export function recordDemoScan(): number {
  const next = readOcrCount() + 1;
  writeOcrCount(next);
  return next;
}

/** Reset the demo scan counter (used on exit + in tests). */
export function resetDemoScans(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(DEMO_OCR_KEY);
  } catch {
    // ignore
  }
}

/**
 * Leave demo mode and drop ALL demo state in one call (Flow E: demo data is NOT
 * migrated on signup). Clears the demo cookie/flag, the seeded store, the OCR scan
 * counter, and the notification seed. Call this on a successful signup-from-demo.
 */
export function clearAllDemoState(): void {
  clearDemoMode();
  resetDemoStore();
  resetDemoScans();
  resetDemoNotifications();
}

/**
 * Leave demo mode but KEEP the booking store, so the bookings the owner built in
 * the demo survive into their new account and can be imported there (Flow E
 * export). Clears the demo flag, the scan counter, and the seeded notifications
 * only. The store is dropped later — after a successful import or an explicit
 * discard (see lib/demo-export.ts / DemoImportPrompt).
 */
export function leaveDemoModeKeepBookings(): void {
  clearDemoMode();
  resetDemoScans();
  resetDemoNotifications();
}

/** Active (non-cancelled, still-current) view for Today + the conflict engine. */
export function demoLoad(today: string = todayIST()): BookingsData {
  const store = readStore();
  const bookings = store.bookings.filter((b) => b.status !== "cancelled" && b.check_out >= today);
  const overrides = store.overrides.filter((o) => o.date >= today);
  return { rooms: store.rooms, bookings, overrides };
}

/**
 * EVERY booking (all statuses, all dates) + rooms — the source for the Bookings
 * list (B1) and detail (B2), which unlike Today must show past and cancelled
 * stays. Filtering/paging happens client-side in lib/bookings-list.ts.
 */
export function demoLoadAll(): { rooms: RoomRow[]; bookings: ActiveBooking[] } {
  const store = readStore();
  return { rooms: store.rooms, bookings: store.bookings };
}

/**
 * The whole store (all statuses, all dates, all overrides) — the source for the
 * Statistics page (14B), which summarises past stays and owner-blocked nights too.
 * computeStats filters cancelled/out-of-range itself, so this hands over everything.
 */
export function demoLoadStats(): { rooms: RoomRow[]; bookings: ActiveBooking[]; overrides: DayOverride[] } {
  const store = readStore();
  return { rooms: store.rooms, bookings: store.bookings, overrides: store.overrides };
}

/** A single booking by id (B2 detail), or null if it's gone. */
export function demoFindBooking(id: string): ActiveBooking | null {
  return readStore().bookings.find((b) => b.id === id) ?? null;
}

/**
 * Mark the balance paid (B2) — sets paid to the total so the balance is zero. A
 * null total is treated as a zero balance (nothing owed), so paid is left as-is.
 * Never throws (02-TRD §7).
 */
export function demoMarkPaid(id: string): BookingActionResult {
  const store = readStore();
  const target = store.bookings.find((b) => b.id === id);
  if (!target) return { ok: false, kind: "ServerError", friendly: "That booking is gone." };
  if (target.total_amount != null) target.paid_amount = target.total_amount;
  writeStore(store);
  return { ok: true, booking: target };
}

/**
 * The demo create decision — pure, so it can be tested without sessionStorage.
 * Runs the SAME conflict check the server does; returns the same result shape.
 */
export function evaluateDemoCreate(store: DemoStore, input: BookingInput): BookingActionResult {
  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room) return { ok: false, kind: "ServerError", friendly: "That room no longer exists." };

  // Free-tier demo cap (Flow E). Mirrors the server's QuotaExceeded so the same
  // QuickAddForm upsell modal opens. Checked before the conflict so the limit is
  // the message even on dates that would also clash.
  if (demoBookingCapReached(store.bookings)) {
    return {
      ok: false,
      kind: "QuotaExceeded",
      friendly:
        "You've added 30 bookings in this demo. Create a free account to keep going — your demo data won't carry over.",
    };
  }

  const blockers = findConflicts(store.bookings, input.roomId, input.checkIn, input.checkOut);
  if (blockers.length > 0) return conflictResult(blockers[0]);

  const created: ActiveBooking = {
    id: cryptoId(),
    client_id: input.clientId ?? null,
    room_id: input.roomId,
    room_name: room.name,
    guest_name: input.guestName,
    guest_phone: input.guestPhone || null,
    total_guests: input.totalGuests ?? null,
    check_in: input.checkIn,
    check_out: input.checkOut,
    total_amount: input.totalAmount ?? null,
    paid_amount: input.paidAmount ?? null,
    source: input.source,
    notes: input.notes?.trim() || null,
    status: "confirmed",
  };
  return { ok: true, booking: created };
}

/** Add a booking to the demo store (or block it). Never throws. */
export function demoCreate(input: BookingInput): BookingActionResult {
  const store = readStore();
  const result = evaluateDemoCreate(store, input);
  if (result.ok) {
    store.bookings.push(result.booking);
    writeStore(store);
  }
  return result;
}

/**
 * Add a room to the demo property (Settings → Rooms). Mirrors the server's
 * free-plan cap so the same UpgradeModal upsell opens at the same point.
 */
export function demoAddRoom(input: RoomInput): RoomActionResult {
  const store = readStore();

  const checked = normalizeRoomInput(input);
  if (!checked.ok) return { ok: false, kind: "ServerError", friendly: checked.friendly };

  if (roomCapReached(store.rooms.length, 1, "free")) {
    return {
      ok: false,
      kind: "QuotaExceeded",
      friendly: `The demo includes up to ${TIER_LIMITS.free.roomsPerProperty} rooms — the same as a free account. Upgrade to Pro for unlimited rooms.`,
    };
  }

  const room: RoomRow = {
    id: cryptoId(),
    name: checked.value.name,
    capacity: checked.value.capacity,
    default_price: checked.value.defaultPrice,
  };
  store.rooms.push(room);
  writeStore(store);
  return { ok: true, room };
}

/**
 * Edit a demo room. The demo store denormalises `room_name` onto each booking
 * row (the server derives it at read time instead), so a rename patches every
 * booking of that room to keep Today/list copy in step.
 */
export function demoUpdateRoom(input: RoomInput & { id: string }): RoomActionResult {
  const store = readStore();

  const checked = normalizeRoomInput(input);
  if (!checked.ok) return { ok: false, kind: "ServerError", friendly: checked.friendly };

  const room = store.rooms.find((r) => r.id === input.id);
  if (!room) return { ok: false, kind: "ServerError", friendly: "That room no longer exists." };

  room.name = checked.value.name;
  room.capacity = checked.value.capacity;
  room.default_price = checked.value.defaultPrice;
  for (const b of store.bookings) {
    if (b.room_id === room.id) b.room_name = room.name;
  }
  writeStore(store);
  return { ok: true, room };
}

/** Cancel a demo booking (status change, never delete). */
export function demoCancel(id: string): BookingActionResult {
  const store = readStore();
  const target = store.bookings.find((b) => b.id === id);
  if (!target) return { ok: false, kind: "ServerError", friendly: "That booking is gone." };
  target.status = "cancelled";
  writeStore(store);
  return { ok: true, booking: target };
}

/**
 * Edit a demo booking. Structurally the server's `UpdateBookingInput`
 * (`{ id } & BookingInput`) — defined inline so this client-safe module never
 * imports the `"use server"` actions file.
 */
export type DemoUpdateInput = { id: string } & BookingInput;

/**
 * The demo edit decision — pure, so it's testable without sessionStorage. Runs
 * the SAME conflict check the server does, EXCLUDING the booking being edited
 * (so it never conflicts with itself), and returns the same result shape. Edits
 * every field except status (cancel is a separate action).
 */
export function evaluateDemoUpdate(store: DemoStore, input: DemoUpdateInput): BookingActionResult {
  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room) return { ok: false, kind: "ServerError", friendly: "That room no longer exists." };

  const target = store.bookings.find((b) => b.id === input.id);
  if (!target) return { ok: false, kind: "ServerError", friendly: "That booking is gone." };

  const blockers = findConflicts(store.bookings, input.roomId, input.checkIn, input.checkOut, input.id);
  if (blockers.length > 0) return conflictResult(blockers[0]);

  target.room_id = input.roomId;
  target.room_name = room.name;
  target.guest_name = input.guestName;
  target.guest_phone = input.guestPhone || null;
  target.total_guests = input.totalGuests ?? null;
  target.check_in = input.checkIn;
  target.check_out = input.checkOut;
  target.total_amount = input.totalAmount ?? null;
  target.paid_amount = input.paidAmount ?? null;
  target.source = input.source;
  target.notes = input.notes?.trim() || null;
  return { ok: true, booking: target };
}

/** Persist a demo edit (or block it on a conflict). Never throws. */
export function demoUpdate(input: DemoUpdateInput): BookingActionResult {
  const store = readStore();
  const result = evaluateDemoUpdate(store, input);
  if (result.ok) writeStore(store);
  return result;
}

/** Apply the same override to the store decision — pure, testable without storage. */
export function applyDemoOverrides(store: DemoStore, input: OverrideInput): DayOverride[] {
  const touched: DayOverride[] = [];
  for (const date of input.dates) {
    let row = store.overrides.find((o) => o.room_id === input.roomId && o.date === date);
    if (!row) {
      row = {
        id: cryptoId(),
        room_id: input.roomId,
        date,
        price_override: null,
        is_blocked: false,
        note: null,
      };
      store.overrides.push(row);
    }

    if (input.isBlocked !== undefined) row.is_blocked = input.isBlocked;

    if (input.priceOverride !== undefined) row.price_override = input.priceOverride;

    // Note is independent. Undefined => keep, null/empty => clear.
    if (input.note !== undefined) {
      if (input.note === null) {
        row.note = null;
      } else {
        const trimmed = input.note.trim();
        row.note = trimmed === "" ? null : trimmed;
      }
    }

    touched.push(row);
  }

  // Drop rows that no longer carry any override (keeps the store clean).
  store.overrides = store.overrides.filter((o) => o.is_blocked || o.price_override != null || (o.note ?? null) != null);
  return touched.filter((o) => o.is_blocked || o.price_override != null || (o.note ?? null) != null);
}

/** Block/unblock or price demo dates. Never throws (02-TRD §7). */
export function demoSetOverrides(input: OverrideInput): OverrideResult {
  const store = readStore();
  if (!store.rooms.some((r) => r.id === input.roomId)) {
    return { ok: false, kind: "ServerError", friendly: "That room no longer exists." };
  }
  const overrides = applyDemoOverrides(store, input);
  writeStore(store);
  return { ok: true, overrides };
}
