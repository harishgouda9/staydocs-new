/**
 * Demo store — the "Try without signing in" sales tool (03-APP-FLOW Flow E).
 * Seeded rooms + bookings live in sessionStorage only; demo NEVER touches
 * Supabase and NEVER throws (02-TRD §7). The double-booking block still works:
 * the same pure `findConflicts` is the authority here that the server is in real
 * mode, so an owner can watch a conflict get blocked in the demo.
 *
 * Seed dates are relative to today (IST) so the demo always looks current.
 */
import { findConflicts } from "./availability";
import {
  conflictResult,
  type ActiveBooking,
  type BookingActionResult,
  type BookingInput,
  type BookingsData,
  type RoomRow,
} from "./bookings";
import { addDays, todayIST } from "./utils";

const STORE_KEY = "sd_demo_store";

interface DemoStore {
  rooms: RoomRow[];
  bookings: ActiveBooking[];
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
    booking(seaView, "Anita Desai", addDays(today, -1), addDays(today, 2), "direct", 5000, 5000),
    // Checks out today.
    booking(garden, "Meera Nair", addDays(today, -4), today, "airbnb", 7200, 7200),
    // Checks in today (adjacent to Meera — no overlap, half-open).
    booking(garden, "Ravi Kumar", today, addDays(today, 3), "walk_in", 5400, 2000),
  ];

  return { rooms: [seaView, garden], bookings };
}

function booking(
  room: RoomRow,
  guest: string,
  checkIn: string,
  checkOut: string,
  source: ActiveBooking["source"],
  total: number,
  paid: number,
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
    status: "confirmed",
  };
}

function readStore(): DemoStore {
  if (typeof sessionStorage === "undefined") return seedStore();
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as DemoStore;
  } catch {
    // fall through to a fresh seed
  }
  const seeded = seedStore();
  writeStore(seeded);
  return seeded;
}

function writeStore(store: DemoStore): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // sessionStorage unavailable (private mode) — demo still works in-memory.
  }
}

/** Drop the demo data so the next read re-seeds (used on exit and in tests). */
export function resetDemoStore(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(STORE_KEY);
  } catch {
    // ignore
  }
}

/** Active (non-cancelled, still-current) view for Today + the conflict engine. */
export function demoLoad(today: string = todayIST()): BookingsData {
  const store = readStore();
  const bookings = store.bookings.filter((b) => b.status !== "cancelled" && b.check_out >= today);
  return { rooms: store.rooms, bookings };
}

/**
 * The demo create decision — pure, so it can be tested without sessionStorage.
 * Runs the SAME conflict check the server does; returns the same result shape.
 */
export function evaluateDemoCreate(store: DemoStore, input: BookingInput): BookingActionResult {
  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room) return { ok: false, kind: "ServerError", friendly: "That room no longer exists." };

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

/** Cancel a demo booking (status change, never delete). */
export function demoCancel(id: string): BookingActionResult {
  const store = readStore();
  const target = store.bookings.find((b) => b.id === id);
  if (!target) return { ok: false, kind: "ServerError", friendly: "That booking is gone." };
  target.status = "cancelled";
  writeStore(store);
  return { ok: true, booking: target };
}
