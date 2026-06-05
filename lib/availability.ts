/**
 * The conflict-prevention engine — pure math (docs/02-TRD.md §3).
 *
 * "A conflict = two non-cancelled stays on the SAME room whose date ranges
 *  overlap." Half-open nights [check_in, check_out):
 *
 *    overlap ⟺ aIn < bOut AND aOut > bIn
 *
 * Adjacent stays (a.check_out === b.check_in) do NOT overlap — one guest leaves
 * the morning the next arrives. These functions take their data explicitly and
 * touch no I/O, so the SAME logic is the authority in demo mode (no server),
 * Layer 1 (client), and Layer 2 (server) — see lib/actions/bookings.ts.
 *
 * Date strings are zero-padded ISO ("yyyy-MM-dd"), so lexicographic string
 * comparison is chronological — no Date parsing needed.
 */
import type { BookingStatus } from "./database.types";

/** The minimal shape the conflict math needs from a booking. */
export interface BookingLike {
  id: string;
  room_id: string;
  guest_name: string;
  check_in: string;
  check_out: string;
  status: BookingStatus;
}

/** The minimal shape the conflict math needs from a room. */
export interface RoomLike {
  id: string;
}

/**
 * Half-open overlap test (02-TRD §3). Returns false for adjacent ranges.
 *   rangesOverlap("2026-06-12","2026-06-14","2026-06-13","2026-06-15") → true
 *   rangesOverlap("2026-06-12","2026-06-14","2026-06-14","2026-06-16") → false (adjacent)
 */
export function rangesOverlap(
  aIn: string,
  aOut: string,
  bIn: string,
  bOut: string,
): boolean {
  return aIn < bOut && aOut > bIn;
}

/** True when [checkIn, checkOut) is a valid, non-empty stay. */
export function isValidRange(checkIn: string, checkOut: string): boolean {
  return Boolean(checkIn) && Boolean(checkOut) && checkOut > checkIn;
}

/**
 * Every non-cancelled booking in `roomId` that overlaps [checkIn, checkOut).
 * `excludeBookingId` skips a booking being edited (so it never conflicts with
 * itself). Returns [] for an invalid range — the caller's validation handles it.
 */
export function findConflicts(
  bookings: readonly BookingLike[],
  roomId: string,
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string,
): BookingLike[] {
  if (!roomId || !isValidRange(checkIn, checkOut)) return [];
  return bookings.filter(
    (b) =>
      b.room_id === roomId &&
      b.status !== "cancelled" &&
      b.id !== excludeBookingId &&
      rangesOverlap(checkIn, checkOut, b.check_in, b.check_out),
  );
}

/** The single booking that blocks [checkIn, checkOut) in `roomId`, or null. */
export function firstConflict(
  bookings: readonly BookingLike[],
  roomId: string,
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string,
): BookingLike | null {
  return findConflicts(bookings, roomId, checkIn, checkOut, excludeBookingId)[0] ?? null;
}

/**
 * True when an owner-blocked date falls inside [checkIn, checkOut). A blocked
 * date `d` makes the night [d, d+1) unavailable, so it blocks the stay when
 * checkIn <= d < checkOut. An invalid range can't be blocked (nothing to check).
 */
export function isRangeBlocked(
  blockedDates: readonly string[],
  checkIn: string,
  checkOut: string,
): boolean {
  if (!isValidRange(checkIn, checkOut)) return false;
  return blockedDates.some((d) => d >= checkIn && d < checkOut);
}

/**
 * Rooms with NO conflicting booking AND no owner-blocked night for
 * [checkIn, checkOut) — the set the Quick Add dropdown shows (03-APP-FLOW Flow
 * A). A blocked date counts as unavailable exactly like a booking does. For an
 * invalid range, every room is returned (nothing to filter against yet).
 */
export function getAvailableRooms<R extends RoomLike>(
  rooms: readonly R[],
  bookings: readonly BookingLike[],
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string,
  blockedByRoom?: ReadonlyMap<string, readonly string[]>,
): R[] {
  if (!isValidRange(checkIn, checkOut)) return [...rooms];
  return rooms.filter(
    (r) =>
      findConflicts(bookings, r.id, checkIn, checkOut, excludeBookingId).length === 0 &&
      !isRangeBlocked(blockedByRoom?.get(r.id) ?? [], checkIn, checkOut),
  );
}

// ── Postgres error classification (Layer 3 → typed error mapping) ─────────────

function pgCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return code == null ? undefined : String(code);
  }
  return undefined;
}

/**
 * True when the error is the `no_double_booking` exclusion-constraint violation
 * (SQLSTATE 23P01) — Layer 3 physically rejecting an overlap. The server maps
 * this to a friendly ConflictError (02-TRD §3).
 */
export function isExclusionViolation(error: unknown): boolean {
  return pgCode(error) === "23P01";
}

/** True for a unique-constraint violation (23505) — e.g. a client_id replay. */
export function isUniqueViolation(error: unknown): boolean {
  return pgCode(error) === "23505";
}
