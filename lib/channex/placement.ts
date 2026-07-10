/**
 * Shared room-placement planner — PURE, no I/O. BOTH sync engines import it:
 * the calendar link (lib/ical/import.ts) and instant sync (Channex inbound, CX4).
 *
 * "Place an incoming stay into ANY free room of the mapped set; when every room
 * is full for those nights it is a conflict — captured, never dropped." Half-open
 * nights [check_in, check_out) via rangesOverlap, identical to lib/availability.ts,
 * so all three conflict layers and both engines agree on what "free" means.
 *
 * Extracted from lib/ical/import.ts unchanged (09 CX2) so iCal behavior stays
 * bit-identical — import.ts re-imports these primitives.
 */
import type { BookingStatus } from "@/lib/database.types";
import { rangesOverlap } from "@/lib/availability";

/** A booked interval within one room (half-open [in, out)). */
export interface OccupancyInterval {
  id: string;
  in: string; // check_in  (yyyy-MM-dd)
  out: string; // check_out (yyyy-MM-dd)
}

/** The slice of a booking the planner reasons over — origin-agnostic. */
export interface PlacementBooking {
  id: string;
  room_id: string;
  check_in: string;
  check_out: string;
  status: BookingStatus;
}

/** Per-room occupancy model built from existing non-cancelled bookings. */
export function buildOccupancy(
  existing: readonly PlacementBooking[],
  roomIds: readonly string[],
): Map<string, OccupancyInterval[]> {
  const occ = new Map<string, OccupancyInterval[]>();
  for (const id of roomIds) occ.set(id, []);
  for (const b of existing) {
    if (b.status === "cancelled") continue;
    const list = occ.get(b.room_id);
    if (!list) continue; // booking in a room not mapped to this set — ignore
    list.push({ id: b.id, in: b.check_in, out: b.check_out });
  }
  return occ;
}

/** First interval in `roomId` overlapping [cin, cout), or null. */
export function overlapIn(
  occ: Map<string, OccupancyInterval[]>,
  roomId: string,
  cin: string,
  cout: string,
): OccupancyInterval | null {
  const list = occ.get(roomId) ?? [];
  for (const iv of list) {
    if (rangesOverlap(cin, cout, iv.in, iv.out)) return iv;
  }
  return null;
}

/** The first room in `roomIds` with no interval overlapping [cin, cout), or null. */
export function findFreeRoom(
  occ: Map<string, OccupancyInterval[]>,
  roomIds: readonly string[],
  cin: string,
  cout: string,
): string | null {
  return roomIds.find((id) => overlapIn(occ, id, cin, cout) === null) ?? null;
}

/** Move (or insert) the interval `id` in `roomId` to [cin, cout). */
export function replaceInterval(
  occ: Map<string, OccupancyInterval[]>,
  roomId: string,
  id: string,
  cin: string,
  cout: string,
): void {
  const list = occ.get(roomId);
  if (!list) return;
  const iv = list.find((x) => x.id === id);
  if (iv) {
    iv.in = cin;
    iv.out = cout;
  } else {
    list.push({ id, in: cin, out: cout });
  }
}

/** Outcome of placing a fresh incoming stay into a mapped room set. */
export type Placement =
  | { placed: true; roomId: string }
  | { placed: false; roomId?: string; conflictingBookingId?: string };

/**
 * Place a NEW stay [cin, cout) into the first free room of `roomIds`, recording it
 * in `occ` so later placements see it. When every mapped room is full, return a
 * conflict carrying the blocker id from the first room — captured, never dropped.
 * `newId` tags the placed interval for later reference.
 */
export function placeStay(
  occ: Map<string, OccupancyInterval[]>,
  roomIds: readonly string[],
  cin: string,
  cout: string,
  newId: string,
): Placement {
  const freeRoom = findFreeRoom(occ, roomIds, cin, cout);
  if (freeRoom) {
    occ.get(freeRoom)!.push({ id: newId, in: cin, out: cout });
    return { placed: true, roomId: freeRoom };
  }
  const blockerRoom = roomIds[0];
  const blocker = blockerRoom ? overlapIn(occ, blockerRoom, cin, cout) : null;
  return { placed: false, roomId: blockerRoom, conflictingBookingId: blocker?.id };
}
