/**
 * Statistics (14B) — pure range math. No I/O, fully unit-testable; the async fetch
 * (real Supabase / demo store) lives in lib/hooks/useStats.ts and hands these the
 * same rooms + bookings + day_overrides, so demo and real compute identically.
 *
 * Date strings are zero-padded ISO ("yyyy-MM-dd"). A range is an INCLUSIVE span of
 * calendar days [start, end]; a "room-night" is one room on one of those nights.
 * Bookings are half-open [check_in, check_out) — same convention as availability.ts.
 */
import type { ActiveBooking, DayOverride, RoomRow } from "./bookings";
import { BOOKING_SOURCES } from "./bookings";
import type { BookingSource } from "./database.types";
import { addDays, formatDateIN, todayIST } from "./utils";

/**
 * The only booking fields the stats math reads. The real fetch selects exactly
 * these (no guest name/phone/email leaves Postgres for the chart), and a full
 * `ActiveBooking` from the demo store is a structural superset.
 */
export type StatsBooking = Pick<
  ActiveBooking,
  "room_id" | "check_in" | "check_out" | "total_amount" | "paid_amount" | "source" | "status"
>;

export type StatsRangeKey = "today" | "week" | "month" | "custom";

export interface StatsRange {
  key: StatsRangeKey;
  /** Inclusive first day. */
  start: string;
  /** Inclusive last day. */
  end: string;
}

/** The range selector chips (sentence case — no jargon). */
export const STATS_RANGES: { key: StatsRangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "custom", label: "Custom" },
];

export interface SourceStat {
  source: BookingSource;
  bookings: number;
  revenue: number;
}

export interface TrendPoint {
  /** First day of the bucket. */
  start: string;
  /** Short axis label (day number for daily buckets, "12 Jun" for weekly). */
  label: string;
  /** Collected revenue (₹) attributed to arrivals in the bucket. */
  value: number;
}

export interface PropertyStats {
  range: StatsRange;
  occupancyPct: number;
  /** Collected — Σ paid_amount of non-cancelled bookings overlapping the range. */
  revenue: number;
  /** Σ (total_amount − paid_amount) over those same bookings. */
  pending: number;
  /** Non-cancelled bookings overlapping the range. */
  bookings: number;
  checkIns: number;
  checkOuts: number;
  /** Average daily rate = revenue ÷ booked room-nights (0 when none booked). */
  adr: number;
  bookedRoomNights: number;
  availableRoomNights: number;
  bySource: SourceStat[];
  trend: TrendPoint[];
}

// ── Date helpers (UTC-anchored day index, so string dates compare cleanly) ──────

/** Whole-day index for a date (days since epoch, UTC midnight). */
function idx(date: string): number {
  return Math.floor(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

function dateFromIdx(i: number): string {
  return new Date(i * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday for the given date. */
function mondayWeekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

function endOfMonth(date: string): string {
  const [y, m] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate(); // day 0 of next month
  return `${date.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

/**
 * Turn a selector key (+ optional custom dates) into a concrete inclusive range.
 * "This week" is the Monday-anchored week containing today; an inverted custom
 * range is clamped so end ≥ start.
 */
export function resolveRange(
  key: StatsRangeKey,
  today: string = todayIST(),
  custom?: { start?: string; end?: string },
): StatsRange {
  switch (key) {
    case "today":
      return { key, start: today, end: today };
    case "week": {
      const start = addDays(today, -mondayWeekday(today));
      return { key, start, end: addDays(start, 6) };
    }
    case "month":
      return { key, start: `${today.slice(0, 7)}-01`, end: endOfMonth(today) };
    case "custom": {
      const start = custom?.start || today;
      const end = custom?.end && custom.end >= start ? custom.end : start;
      return { key, start, end };
    }
  }
}

// ── Core room-night math ────────────────────────────────────────────────────────

/** Nights of one booking that fall inside the half-open day window [startIdx, endExcl). */
function nightsInWindow(b: StatsBooking, startIdx: number, endExcl: number): number {
  const lo = Math.max(idx(b.check_in), startIdx);
  const hi = Math.min(idx(b.check_out), endExcl);
  return Math.max(0, hi - lo);
}

/** Occupancy for one inclusive span: booked room-nights ÷ available (rooms × nights − blocked). */
function occupancyForSpan(
  rooms: RoomRow[],
  active: StatsBooking[],
  overrides: Pick<DayOverride, "room_id" | "date" | "is_blocked">[],
  start: string,
  end: string,
): { pct: number; booked: number; available: number } {
  const startIdx = idx(start);
  const endExcl = idx(end) + 1;
  const nights = endExcl - startIdx;

  const roomIds = new Set(rooms.map((r) => r.id));
  const blocked = overrides.filter(
    (o) => o.is_blocked && roomIds.has(o.room_id) && idx(o.date) >= startIdx && idx(o.date) < endExcl,
  ).length;

  const available = Math.max(0, rooms.length * nights - blocked);
  const booked = active.reduce((sum, b) => sum + nightsInWindow(b, startIdx, endExcl), 0);
  const pct = available > 0 ? Math.round((booked / available) * 100) : 0;
  return { pct, booked, available };
}

function computeBySource(overlapping: StatsBooking[]): SourceStat[] {
  const order = new Map(BOOKING_SOURCES.map((s, i) => [s, i] as const));
  const map = new Map<BookingSource, SourceStat>();
  for (const b of overlapping) {
    const cur = map.get(b.source) ?? { source: b.source, bookings: 0, revenue: 0 };
    cur.bookings += 1;
    cur.revenue += b.paid_amount ?? 0;
    map.set(b.source, cur);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.revenue - a.revenue || b.bookings - a.bookings || order.get(a.source)! - order.get(b.source)!,
  );
}

function computeTrend(active: StatsBooking[], range: StatsRange): TrendPoint[] {
  const startIdx = idx(range.start);
  const endIdx = idx(range.end);
  const days = endIdx - startIdx + 1;
  const step = days > 31 ? 7 : 1; // daily up to a month, then weekly
  const weekly = step === 7;

  const points: TrendPoint[] = [];
  for (let d = startIdx; d <= endIdx; d += step) {
    const bucketEnd = Math.min(d + step - 1, endIdx);
    const value = active.reduce((sum, b) => {
      const ci = idx(b.check_in);
      return ci >= d && ci <= bucketEnd ? sum + (b.paid_amount ?? 0) : sum;
    }, 0);
    const start = dateFromIdx(d);
    points.push({ start, label: weekly ? formatDateIN(start) : String(new Date(`${start}T00:00:00Z`).getUTCDate()), value });
  }
  return points;
}

/**
 * The whole stats payload for a range. `allBookings` may be any superset of the
 * range (the fetch over-selects, e.g. a stay that started before `start`); every
 * metric re-derives its own exact predicate here. Cancelled bookings are excluded
 * up front. Pure — the fixture tests call this directly.
 */
export function computeStats(
  rooms: RoomRow[],
  allBookings: StatsBooking[],
  overrides: Pick<DayOverride, "room_id" | "date" | "is_blocked">[],
  range: StatsRange,
): PropertyStats {
  const active = allBookings.filter((b) => b.status !== "cancelled");
  const startIdx = idx(range.start);
  const endIdx = idx(range.end);
  const endExcl = endIdx + 1;

  const occ = occupancyForSpan(rooms, active, overrides, range.start, range.end);

  const overlapping = active.filter((b) => nightsInWindow(b, startIdx, endExcl) > 0);
  const revenue = overlapping.reduce((sum, b) => sum + (b.paid_amount ?? 0), 0);
  const totalBooked = overlapping.reduce((sum, b) => sum + (b.total_amount ?? 0), 0);
  const pending = totalBooked - revenue;

  const checkIns = active.filter((b) => {
    const ci = idx(b.check_in);
    return ci >= startIdx && ci <= endIdx;
  }).length;
  const checkOuts = active.filter((b) => {
    const co = idx(b.check_out);
    return co >= startIdx && co <= endIdx;
  }).length;

  return {
    range,
    occupancyPct: occ.pct,
    revenue,
    pending,
    bookings: overlapping.length,
    checkIns,
    checkOuts,
    adr: occ.booked > 0 ? Math.round(revenue / occ.booked) : 0,
    bookedRoomNights: occ.booked,
    availableRoomNights: occ.available,
    bySource: computeBySource(overlapping),
    trend: computeTrend(active, range),
  };
}
