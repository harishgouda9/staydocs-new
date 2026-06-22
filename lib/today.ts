/**
 * Today (T1) — pure summary + search math. No I/O, fully unit-testable, and the
 * single definition the Today screen AND the (future) Statistics page (14B) share
 * so the strip and the full stats never disagree. Both real mode and demo mode
 * feed these the same `BookingsData`/booking rows, so parity is automatic.
 *
 * Date strings are zero-padded ISO ("yyyy-MM-dd"), so lexicographic string
 * comparison is chronological — same convention as lib/availability.ts.
 */
import type { ActiveBooking, RoomRow } from "./bookings";

export interface TodayStats {
  /** Rooms occupied tonight ÷ total rooms, 0–100 (rounded). 0 when no rooms. */
  occupancyPct: number;
  /** Rooms occupied tonight (numerator of the "1/2" front-desk count). */
  occupied: number;
  /** Total rooms (denominator of the "1/2" count). */
  roomCount: number;
  /** Total amount of today's check-ins — the money arriving at the desk today. */
  revenue: number;
  /** Outstanding balance across today's check-ins — what's still to collect. */
  pending: number;
}

/** Half-open occupancy: a room is taken tonight when check_in ≤ today < check_out. */
function staysTonight(b: ActiveBooking, today: string): boolean {
  return b.check_in <= today && b.check_out > today;
}

/**
 * The three Today numbers (occupancy, today's revenue, today's pending). Revenue
 * and pending are scoped to today's check-ins (arrivals) — the front-desk view of
 * "who's coming and what they still owe" — while occupancy reflects every room
 * filled tonight. Pure so the strip and /stats compute it identically.
 */
export function todayStats(
  rooms: RoomRow[],
  bookings: ActiveBooking[],
  today: string,
): TodayStats {
  const occupied = new Set(bookings.filter((b) => staysTonight(b, today)).map((b) => b.room_id));
  const occupancyPct = rooms.length === 0 ? 0 : Math.round((occupied.size / rooms.length) * 100);

  const arrivals = bookings.filter((b) => b.check_in === today);
  const revenue = arrivals.reduce((sum, b) => sum + (b.total_amount ?? 0), 0);
  const pending = arrivals.reduce((sum, b) => {
    if (b.total_amount == null || b.paid_amount == null) return sum;
    const balance = b.total_amount - b.paid_amount;
    return balance > 0 ? sum + balance : sum;
  }, 0);

  return { occupancyPct, occupied: occupied.size, roomCount: rooms.length, revenue, pending };
}

/**
 * Case-insensitive search on guest name OR phone. An empty/whitespace query
 * returns [] (the Today search hides its results until the owner types). Phone
 * matching compares digits only, so "98765" finds "+91 98765 43210". Results are
 * ordered by guest name for a calm, scannable list.
 */
export function searchBookings(bookings: ActiveBooking[], query: string): ActiveBooking[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const digits = q.replace(/\D/g, "");

  return bookings
    .filter((b) => {
      if (b.guest_name.toLowerCase().includes(q)) return true;
      if (digits && b.guest_phone) return b.guest_phone.replace(/\D/g, "").includes(digits);
      return false;
    })
    .sort((a, b) => a.guest_name.localeCompare(b.guest_name) || a.id.localeCompare(b.id));
}
