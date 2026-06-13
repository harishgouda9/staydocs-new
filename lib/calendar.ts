/**
 * Pure calendar math for the room calendar (C2) and the C1 7-day strips.
 *
 * No I/O and no React — every function takes its data explicitly so the same
 * logic drives the live grid, the demo, and the unit tests. Dates are zero-padded
 * ISO ("yyyy-MM-dd"), so lexicographic comparison is chronological.
 *
 * The 9 calendar-cell states are 04-UIUX-BRIEF §6 — validated, do not rename:
 *   spacer · past-blank · past-booked · available · upcoming-booked ·
 *   today · selected · range (multi-drag) · blocked
 */
import type { BookingLike } from "./availability";
import { addDays, nightsBetween } from "./utils";

/** One of the 9 validated cell states (04-UIUX-BRIEF §6). */
export type CellState =
  | "spacer" // empty leading cell that aligns the month to Monday
  | "past-blank" // a past day with no booking
  | "past-booked" // a past day inside a stay (channel stripe at 40%, no strikethrough)
  | "available" // today-or-future, free (white + hairline, price shown)
  | "upcoming-booked" // today-or-future inside a stay (beige, strikethrough, stripe)
  | "today" // the current IST day (sage-tint + 2px sage ring — never red/amber)
  | "selected" // a single tapped day (ink fill, white text)
  | "range" // part of a multi-drag selection (same ink fill, 6px gaps)
  | "blocked"; // owner-blocked (surface-muted, dashed border, ban icon)

export interface CellResolveInput {
  /** ISO date for the cell, or null for a leading spacer. */
  date: string | null;
  /** Today in IST ("yyyy-MM-dd"). */
  today: string;
  /** The booking covering this night, if any (booking wins over selection). */
  booking?: BookingLike | null;
  /** True when the owner has blocked this date. */
  blocked?: boolean;
  /** True when the date is in the current selection. */
  selected?: boolean;
  /** True when the selection spans more than one date (a drag, not a tap). */
  multi?: boolean;
}

/**
 * Resolve a cell to exactly one of the 9 states (04-UIUX-BRIEF §6). Priority,
 * highest first:
 *   1. spacer (no date)         — nothing to render
 *   2. booking present          — a stay always shows (you can't block over it)
 *   3. selection                — ink fill; `multi` distinguishes drag-range
 *   4. blocked                  — owner block (dashed)
 *   5. today                    — sage ring landmark
 *   6. past vs available
 */
export function resolveCellState(input: CellResolveInput): CellState {
  const { date, today, booking, blocked, selected, multi } = input;
  if (!date) return "spacer";
  if (booking) return date < today ? "past-booked" : "upcoming-booked";
  if (selected) return multi ? "range" : "selected";
  if (blocked) return "blocked";
  if (date === today) return "today";
  if (date < today) return "past-blank";
  return "available";
}

/** True when a date can be tapped/blocked: today or later, and not booked. */
export function isSelectable(date: string, today: string, booking?: BookingLike | null): boolean {
  return date >= today && !booking;
}

/**
 * Every date from `a` to `b` inclusive, ascending — the multi-drag range. Order
 * of the two ends doesn't matter (drag up or down).
 *   datesInRange("2026-06-14", "2026-06-12") -> ["2026-06-12","2026-06-13","2026-06-14"]
 */
export function datesInRange(a: string, b: string): string[] {
  const start = a <= b ? a : b;
  const end = a <= b ? b : a;
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * True when ascending ISO dates form ONE unbroken run (each the next calendar
 * day). Empty / single is trivially contiguous. Drives the C2 "Book" rule — a
 * booking can't span a gap.
 *   isContiguous(["2026-08-06","2026-08-07","2026-08-08"]) -> true
 *   isContiguous(["2026-08-06","2026-08-09"])             -> false
 */
export function isContiguous(dates: readonly string[]): boolean {
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] !== addDays(dates[i - 1], 1)) return false;
  }
  return true;
}

/**
 * True when ANY of the dates is already booked or owner-blocked — i.e. not free
 * to book. `nights` maps a booked night to its booking; `blocked` is the set of
 * blocked dates (both per-room). Used with isContiguous to gate "Book these
 * dates": a booking needs one continuous stretch of FREE nights.
 */
export function hasBookedOrBlocked(
  dates: readonly string[],
  nights: ReadonlyMap<string, unknown>,
  blocked: ReadonlySet<string>,
): boolean {
  return dates.some((d) => nights.get(d) != null || blocked.has(d));
}

/** One month of the grid: a header label plus Monday-aligned day cells. */
export interface CalendarMonth {
  /** Stable key, e.g. "2026-06". */
  key: string;
  /** Display header, e.g. "June 2026". */
  label: string;
  /** Cells in row-major order: leading nulls (spacers) then each ISO day. */
  cells: (string | null)[];
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Monday-first weekday index (0 = Monday … 6 = Sunday) for an ISO date. */
export function mondayIndex(date: string): number {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return (dow + 6) % 7;
}

/**
 * Build `count` months starting at the month that contains `start`. Each month
 * gets leading spacers so day 1 lands under its Monday-first weekday column.
 */
export function buildMonths(start: string, count: number): CalendarMonth[] {
  const startYear = Number(start.slice(0, 4));
  const startMonth = Number(start.slice(5, 7)) - 1; // 0-based
  const months: CalendarMonth[] = [];

  for (let i = 0; i < count; i++) {
    const year = startYear + Math.floor((startMonth + i) / 12);
    const month = (startMonth + i) % 12;
    const mm = String(month + 1).padStart(2, "0");
    const first = `${year}-${mm}-01`;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    const cells: (string | null)[] = [];
    for (let s = 0; s < mondayIndex(first); s++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${mm}-${String(d).padStart(2, "0")}`);
    }

    months.push({ key: `${year}-${mm}`, label: `${MONTH_NAMES[month]} ${year}`, cells });
  }
  return months;
}

/**
 * Map each booked NIGHT to its booking for one room. A stay [check_in, check_out)
 * covers the nights check_in … check_out-1 (half-open). Cancelled stays are
 * skipped. Overlaps are impossible (the exclusion constraint), so one booking
 * per night.
 */
export function nightsByDate<B extends BookingLike>(bookings: readonly B[]): Map<string, B> {
  const map = new Map<string, B>();
  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    const n = nightsBetween(b.check_in, b.check_out);
    for (let i = 0; i < n; i++) map.set(addDays(b.check_in, i), b);
  }
  return map;
}
