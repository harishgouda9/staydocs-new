/**
 * Channex availability math — PURE, no I/O (docs/07 §3.1 step 5).
 *
 * A night [d, d+1) is UNAVAILABLE for a member room when a non-cancelled booking
 * covers it (check_in <= d < check_out) or the owner blocked that room-night.
 * Availability for the room type on date d = the number of member rooms with
 * neither. Half-open [check_in, check_out) — the same rule as lib/availability.ts,
 * so every conflict layer and BOTH sync engines agree on what "free" means.
 *
 * Bookings imported via the calendar link (iCal) count exactly like walk-ins or
 * Channex bookings: the math reads the one shared bookings table and never looks
 * at origin. That is what stops the two engines from overselling each other.
 */
import type { BookingStatus } from "@/lib/database.types";

/** A booking as the availability math sees it — origin-agnostic. */
export interface AvailBooking {
  room_id: string;
  check_in: string; // yyyy-MM-dd
  check_out: string; // yyyy-MM-dd, half-open
  status: BookingStatus;
}

/** One blocked room-night (an owner day_override with is_blocked). */
export interface AvailBlock {
  room_id: string;
  date: string; // yyyy-MM-dd
}

/**
 * Every date string in [from, to] inclusive. UTC-based so it is DST-proof and
 * independent of the runtime timezone. Returns [] for an inverted or empty range.
 */
export function eachNight(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const out: string[] = [];
  const cur = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/**
 * Per-date available room count for one Channex room type over [dateFrom, dateTo]
 * inclusive. `roomIds` = the type's member physical rooms. Result is
 * { 'yyyy-MM-dd': count } — never negative, never above the member-room count,
 * even if a room is both booked and blocked (it is counted unavailable once).
 */
export function computeTypeAvailability(
  roomIds: readonly string[],
  bookings: readonly AvailBooking[],
  blocks: readonly AvailBlock[],
  dateFrom: string,
  dateTo: string,
): Record<string, number> {
  const members = [...new Set(roomIds)];
  const memberSet = new Set(members);

  const active = bookings.filter(
    (b) => b.status !== "cancelled" && memberSet.has(b.room_id),
  );

  const blockedByRoom = new Map<string, Set<string>>();
  for (const bl of blocks) {
    if (!memberSet.has(bl.room_id)) continue;
    let set = blockedByRoom.get(bl.room_id);
    if (!set) {
      set = new Set<string>();
      blockedByRoom.set(bl.room_id, set);
    }
    set.add(bl.date);
  }

  const out: Record<string, number> = {};
  for (const d of eachNight(dateFrom, dateTo)) {
    let free = 0;
    for (const roomId of members) {
      const booked = active.some(
        (b) => b.room_id === roomId && b.check_in <= d && d < b.check_out,
      );
      if (booked) continue;
      if (blockedByRoom.get(roomId)?.has(d)) continue;
      free += 1;
    }
    out[d] = free;
  }
  return out;
}
