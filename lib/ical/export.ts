/**
 * iCal EXPORT feed builder — pure, no I/O (02-TRD §5B export, docs/05 §4).
 *
 * PRIVACY IS STRUCTURAL: every function here takes only occupancy facts
 * (id + dates + source), NEVER a guest name, phone, email, or amount, and the
 * only SUMMARY ever emitted is the literal "Unavailable". The export route must
 * select only these minimal columns so PII cannot reach this code in the first
 * place. The feed is public + unauthenticated, so it must carry zero PII.
 *
 * Two listing styles (02-TRD §5B 5–6):
 *  - room mode: one VEVENT per non-cancelled booking + per owner block on the
 *    room (UIDs booking-{id}@ / block-{id}@).
 *  - room_type mode: one VEVENT per date-range where ALL N rooms are unavailable
 *    (0 of N free) — the listing only shows "Unavailable" once the type sells out.
 *
 * Echo prevention: callers pass `excludeSource` = the OTA that imports this feed,
 * so a booking that came FROM that OTA is never exported back to it (02-TRD §5B).
 */
import type { BookingSource, BookingStatus } from "@/lib/database.types";
import { addDays } from "@/lib/utils";

const DOMAIN = "staydocs.in";

/** The minimal booking shape the export needs — deliberately NO PII fields. */
export interface OccBooking {
  id: string;
  room_id: string;
  check_in: string; // yyyy-MM-dd
  check_out: string; // yyyy-MM-dd
  source: BookingSource;
  status: BookingStatus;
}

/** The minimal override shape — one blocked night per row. */
export interface OccBlock {
  id: string;
  room_id: string;
  date: string; // yyyy-MM-dd
  is_blocked: boolean | null;
}

/** A single all-day busy range, half-open [start, end) (matches OTA convention). */
export interface OccEvent {
  /** Stable UID local-part, e.g. "booking-<id>" / "block-<id>" / "unavail-<date>". */
  uid: string;
  start: string; // yyyy-MM-dd
  end: string; // yyyy-MM-dd
}

// ── Per-room occupancy (room mode) ────────────────────────────────────────────

/**
 * One event per non-cancelled booking and per blocked night for a single room.
 * Cancelled bookings and bookings whose source === excludeSource (echo) are
 * dropped. Blocks are emitted per night (DTEND = night + 1).
 */
export function roomOccupancy(
  bookings: readonly OccBooking[],
  blocks: readonly OccBlock[],
  opts: { roomId: string; excludeSource?: BookingSource },
): OccEvent[] {
  const events: OccEvent[] = [];
  for (const b of bookings) {
    if (b.room_id !== opts.roomId) continue;
    if (b.status === "cancelled") continue;
    if (opts.excludeSource && b.source === opts.excludeSource) continue;
    events.push({ uid: `booking-${b.id}`, start: b.check_in, end: b.check_out });
  }
  for (const o of blocks) {
    if (o.room_id !== opts.roomId || !o.is_blocked) continue;
    events.push({ uid: `block-${o.id}`, start: o.date, end: addDays(o.date, 1) });
  }
  return events;
}

// ── Room-type occupancy (room_type mode) ──────────────────────────────────────

/**
 * Aggregate a set of rooms into "the type is sold out" ranges: a night is busy
 * ONLY when every room in the set is unavailable (booked by a non-excluded
 * booking, or blocked) — 0 of N free. Consecutive busy nights merge into one
 * VEVENT. This is what an OTA listing that maps to N physical rooms should block.
 */
export function roomTypeOccupancy(
  roomIds: readonly string[],
  bookings: readonly OccBooking[],
  blocks: readonly OccBlock[],
  opts: { excludeSource?: BookingSource } = {},
): OccEvent[] {
  const rooms = roomIds.filter(Boolean);
  if (rooms.length === 0) return [];

  // Per-room set of busy nights ("yyyy-MM-dd" the room is occupied that night).
  const busyByRoom = new Map<string, Set<string>>();
  for (const id of rooms) busyByRoom.set(id, new Set());

  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    if (opts.excludeSource && b.source === opts.excludeSource) continue;
    const set = busyByRoom.get(b.room_id);
    if (!set) continue;
    for (let d = b.check_in; d < b.check_out; d = addDays(d, 1)) set.add(d);
  }
  for (const o of blocks) {
    if (!o.is_blocked) continue;
    const set = busyByRoom.get(o.room_id);
    if (!set) continue;
    set.add(o.date);
  }

  // A night is "sold out" when every room is busy that night.
  const allNights = new Set<string>();
  busyByRoom.forEach((set) => set.forEach((d) => allNights.add(d)));
  const soldOut = Array.from(allNights)
    .filter((night) => rooms.every((id) => busyByRoom.get(id)!.has(night)))
    .sort();

  // Merge consecutive sold-out nights into half-open ranges.
  const events: OccEvent[] = [];
  let runStart: string | null = null;
  let prev: string | null = null;
  for (const night of soldOut) {
    if (runStart === null) {
      runStart = night;
    } else if (prev !== null && night !== addDays(prev, 1)) {
      events.push({ uid: `unavail-${runStart}`, start: runStart, end: addDays(prev, 1) });
      runStart = night;
    }
    prev = night;
  }
  if (runStart !== null && prev !== null) {
    events.push({ uid: `unavail-${runStart}`, start: runStart, end: addDays(prev, 1) });
  }
  return events;
}

// ── ICS serialization (RFC 5545) ──────────────────────────────────────────────

/** Fold a content line at 75 octets per RFC 5545 (CRLF + single space). */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 74) {
    parts.push(` ${rest.slice(0, 74)}`);
    rest = rest.slice(74);
  }
  if (rest.length) parts.push(` ${rest}`);
  return parts.join("\r\n");
}

/** "yyyy-MM-dd" → "yyyyMMdd" (VALUE=DATE form). */
function dateValue(ymd: string): string {
  return ymd.slice(0, 10).replace(/-/g, "");
}

/** A UTC DTSTAMP "yyyyMMddTHHmmssZ". */
function stampValue(d: Date): string {
  return `${d.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

export interface BuildFeedOptions {
  /** Calendar name shown in the OTA, e.g. "StayDocs — Sea View". No PII. */
  calName?: string;
  /** Injectable DTSTAMP for deterministic tests. */
  now?: Date;
}

/**
 * Serialize occupancy events into a valid VCALENDAR. SUMMARY is ALWAYS
 * "Unavailable"; no other text is ever emitted. Stable UIDs (`<local>@staydocs.in`)
 * keep the OTA from duplicating events across refreshes.
 */
export function buildICalFeed(events: readonly OccEvent[], opts: BuildFeedOptions = {}): string {
  const stamp = stampValue(opts.now ?? new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StayDocs//Availability//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  if (opts.calName) lines.push(foldLine(`X-WR-CALNAME:${opts.calName}`));

  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      foldLine(`UID:${e.uid}@${DOMAIN}`),
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dateValue(e.start)}`,
      `DTEND;VALUE=DATE:${dateValue(e.end)}`,
      "SUMMARY:Unavailable",
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
