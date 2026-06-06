/**
 * iCal IMPORT planner — pure, no I/O (02-TRD §5B import, docs/05 §4).
 *
 * Given the parsed OTA events, the rooms this channel maps to, and the bookings
 * that already exist, decide what to do WITHOUT touching the database. The route
 * (lib/ical/sync.ts) executes the plan; the Postgres exclusion constraint is the
 * final race guard. Keeping this pure means the tester can force an overlap and
 * assert a conflict is produced (never dropped, never a crash) with no live DB.
 *
 * Key guarantees encoded here:
 *  - Idempotent re-sync: an event already imported (matched by its keyed UID)
 *    yields `skip` (or `update` if its dates moved) — never a duplicate insert.
 *  - Room-type distribution: an incoming reservation goes to ANY free room in the
 *    mapped set; only when ALL N are full is it a conflict.
 *  - Conflict (no free room): a `conflict` item carries the clashing booking id so
 *    the route can write a sync_conflicts row + raise a notification.
 */
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import { rangesOverlap } from "@/lib/availability";
import type { RoomMapping } from "./channels";

/** A VEVENT reduced to what import needs (dates are half-open [in, out)). */
export interface ParsedEvent {
  uid: string;
  checkIn: string; // yyyy-MM-dd
  checkOut: string; // yyyy-MM-dd
  /** OTA SUMMARY (e.g. "Reserved"); never a guest name in practice. */
  summary?: string;
}

/** The slice of an existing booking the planner reasons over. */
export interface ExistingBooking {
  id: string;
  room_id: string;
  check_in: string;
  check_out: string;
  status: BookingStatus;
  channel_reservation_id: string | null;
}

export type ImportAction = "insert" | "update" | "skip" | "conflict";

export interface ImportPlanItem {
  action: ImportAction;
  /** The channel_reservation_id we store/look up (channelType:uid). */
  key: string;
  uid: string;
  checkIn: string;
  checkOut: string;
  summary?: string;
  /** Target room for insert/update. */
  roomId?: string;
  /** Existing booking being kept (skip) or moved (update). */
  existingBookingId?: string;
  /** The booking that blocks an import we couldn't place (conflict). */
  conflictingBookingId?: string;
}

export interface ImportPlan {
  inserts: ImportPlanItem[];
  updates: ImportPlanItem[];
  skips: ImportPlanItem[];
  conflicts: ImportPlanItem[];
  all: ImportPlanItem[];
}

/**
 * Scope a UID to its channel so two OTAs that happen to reuse a UID never collide,
 * and the same feed re-syncs to the same key (idempotent).
 */
export function reservationKey(channelType: BookingSource, uid: string): string {
  return `${channelType}:${uid}`;
}

interface Interval {
  id: string;
  in: string;
  out: string;
}

/** A mutable per-room occupancy model the planner updates as it places events. */
function buildOccupancy(existing: readonly ExistingBooking[], roomIds: readonly string[]): Map<string, Interval[]> {
  const occ = new Map<string, Interval[]>();
  for (const id of roomIds) occ.set(id, []);
  for (const b of existing) {
    if (b.status === "cancelled") continue;
    const list = occ.get(b.room_id);
    if (!list) continue; // booking in a room not mapped to this channel — ignore
    list.push({ id: b.id, in: b.check_in, out: b.check_out });
  }
  return occ;
}

/** First interval in `roomId` overlapping [in, out), or null. */
function overlapIn(occ: Map<string, Interval[]>, roomId: string, cin: string, cout: string): Interval | null {
  const list = occ.get(roomId) ?? [];
  for (const iv of list) {
    if (rangesOverlap(cin, cout, iv.in, iv.out)) return iv;
  }
  return null;
}

/**
 * Plan the import of `events` for one channel. `mapping.roomIds` is the single
 * room (room mode) or the room set (room_type mode). Events are processed in
 * date order so two same-day arrivals deterministically fill different rooms.
 */
export function planImport(
  events: readonly ParsedEvent[],
  existing: readonly ExistingBooking[],
  mapping: RoomMapping,
  channelType: BookingSource,
): ImportPlan {
  const roomIds = mapping.roomIds;
  const occ = buildOccupancy(existing, roomIds);

  // Index already-imported bookings by their keyed UID for idempotent matching.
  const byKey = new Map<string, ExistingBooking>();
  for (const b of existing) {
    if (b.status !== "cancelled" && b.channel_reservation_id) byKey.set(b.channel_reservation_id, b);
  }

  const sorted = [...events].sort((a, b) => (a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : 0));
  const all: ImportPlanItem[] = [];

  for (const ev of sorted) {
    const key = reservationKey(channelType, ev.uid);
    const base: ImportPlanItem = { action: "skip", key, uid: ev.uid, checkIn: ev.checkIn, checkOut: ev.checkOut, summary: ev.summary };

    const already = byKey.get(key);
    if (already) {
      // Seen before. Unchanged dates → idempotent skip.
      if (already.check_in === ev.checkIn && already.check_out === ev.checkOut) {
        all.push({ ...base, action: "skip", roomId: already.room_id, existingBookingId: already.id });
        continue;
      }
      // Dates moved. Keep it in its room if nothing else there overlaps the new range.
      const clash = overlapIn(occ, already.room_id, ev.checkIn, ev.checkOut);
      if (!clash || clash.id === already.id) {
        replaceInterval(occ, already.room_id, already.id, ev.checkIn, ev.checkOut);
        all.push({ ...base, action: "update", roomId: already.room_id, existingBookingId: already.id });
      } else {
        all.push({ ...base, action: "conflict", roomId: already.room_id, existingBookingId: already.id, conflictingBookingId: clash.id });
      }
      continue;
    }

    // New event — place it in the first free room of the set (distribution).
    const freeRoom = roomIds.find((id) => overlapIn(occ, id, ev.checkIn, ev.checkOut) === null);
    if (freeRoom) {
      const placed: Interval = { id: `incoming-${key}`, in: ev.checkIn, out: ev.checkOut };
      occ.get(freeRoom)!.push(placed);
      all.push({ ...base, action: "insert", roomId: freeRoom });
    } else {
      // Every mapped room is full for these dates — capture, don't drop.
      const blockerRoom = roomIds[0];
      const blocker = blockerRoom ? overlapIn(occ, blockerRoom, ev.checkIn, ev.checkOut) : null;
      all.push({ ...base, action: "conflict", roomId: blockerRoom, conflictingBookingId: blocker?.id });
    }
  }

  return {
    inserts: all.filter((i) => i.action === "insert"),
    updates: all.filter((i) => i.action === "update"),
    skips: all.filter((i) => i.action === "skip"),
    conflicts: all.filter((i) => i.action === "conflict"),
    all,
  };
}

function replaceInterval(occ: Map<string, Interval[]>, roomId: string, id: string, cin: string, cout: string): void {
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
