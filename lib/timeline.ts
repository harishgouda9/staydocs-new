/**
 * All-rooms timeline (C3) — pure axis / bar / virtualization math. No I/O, no
 * React, so the heavy screen's geometry is unit-tested in isolation and the same
 * logic drives the live grid, the demo, and the tests. Dates are zero-padded ISO
 * ("yyyy-MM-dd"); bookings are half-open [check_in, check_out) like everywhere else.
 */
import type { ActiveBooking } from "./bookings";
import { addDays, nightsBetween } from "./utils";

/** Fixed cell geometry (px). One column per night, one row per room. */
export const COL_W = 44;
export const ROW_H = 56;
export const LABEL_W = 132; // sticky left room column
export const HEADER_H = 60; // sticky top date header

/** Axis span: a week of past context, then ~two months ahead (66 columns total). */
export const DAYS_BEFORE = 7;
export const DAYS_AFTER = 58;

/**
 * Render-window fallbacks used when the viewport can't be measured (SSR / jsdom),
 * so the grid still windows to a bounded slice instead of rendering everything.
 */
export const FALLBACK_COLS = 28;
export const FALLBACK_ROWS = 12;
export const BUFFER_COLS = 4;
export const BUFFER_ROWS = 3;

/** The full day axis: `before` days before today through `after` days after (inclusive). */
export function buildDays(today: string, before: number, after: number): string[] {
  const out: string[] = [];
  for (let i = -before; i <= after; i += 1) out.push(addDays(today, i));
  return out;
}

export interface BarSegment {
  booking: ActiveBooking;
  /** First column index on the axis (clamped to ≥ 0). */
  startIdx: number;
  /** Number of columns the bar spans within the axis. */
  span: number;
  /** The stay begins before the axis start (draw a left "continues" edge). */
  clippedStart: boolean;
  /** The stay ends after the axis end. */
  clippedEnd: boolean;
}

/**
 * Booking bars for one room, clipped to the axis [0, total). A stay covers nights
 * [check_in, check_out); its bar spans those columns. Cancelled stays are skipped;
 * stays entirely outside the axis are dropped. Overlaps are impossible (the DB
 * exclusion constraint), so bars in a room never collide.
 */
export function barsForRoom(
  bookings: readonly ActiveBooking[],
  axisStart: string,
  total: number,
): BarSegment[] {
  const out: BarSegment[] = [];
  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    const s = nightsBetween(axisStart, b.check_in);
    const e = nightsBetween(axisStart, b.check_out); // exclusive
    const startIdx = Math.max(0, s);
    const endIdx = Math.min(total, e);
    if (endIdx <= startIdx) continue; // no visible nights on the axis
    out.push({ booking: b, startIdx, span: endIdx - startIdx, clippedStart: s < 0, clippedEnd: e > total });
  }
  return out;
}

export interface RenderWindow {
  start: number;
  count: number;
}

/**
 * One axis of the virtualization window: from the scroll offset + viewport size
 * (or a fallback count when the viewport is unmeasured), padded by `buffer` on
 * each side and clamped to `total`. Renders only `count` items from `start`.
 */
export function computeWindow(
  scrollPx: number,
  viewportPx: number,
  sizePx: number,
  total: number,
  fallbackCount: number,
  buffer: number,
): RenderWindow {
  const visible = viewportPx > 0 ? Math.ceil(viewportPx / sizePx) : fallbackCount;
  const start = Math.max(0, Math.floor(Math.max(0, scrollPx) / sizePx) - buffer);
  const count = Math.max(0, Math.min(total - start, visible + buffer * 2));
  return { start, count };
}

/** Axis column index for a date, or -1 when it falls outside [0, total). */
export function colOf(axisStart: string, date: string, total: number): number {
  const i = nightsBetween(axisStart, date);
  return i >= 0 && i < total ? i : -1;
}

/** A room is "booked today" when a non-cancelled stay covers tonight, else available. */
export function roomTodayStatus(
  roomBookings: readonly ActiveBooking[],
  today: string,
): "booked" | "available" {
  const taken = roomBookings.some(
    (b) => b.status !== "cancelled" && b.check_in <= today && b.check_out > today,
  );
  return taken ? "booked" : "available";
}

/** Minimal shape of an open sync conflict the timeline needs to mark a cell. */
export interface ConflictLike {
  id: string;
  room_id: string | null;
  incoming_check_in: string | null;
  incoming_check_out: string | null;
}

export interface ConflictSegment {
  id: string;
  roomId: string;
  startIdx: number;
  span: number;
}

/**
 * Open OTA conflicts mapped to per-room column spans, clipped to the axis. A
 * conflict with no room or no dates can't be placed and is skipped; the channels
 * screen still lists it for resolution.
 */
export function conflictSegments(
  conflicts: readonly ConflictLike[],
  axisStart: string,
  total: number,
): ConflictSegment[] {
  const out: ConflictSegment[] = [];
  for (const c of conflicts) {
    if (!c.room_id || !c.incoming_check_in || !c.incoming_check_out) continue;
    const s = nightsBetween(axisStart, c.incoming_check_in);
    const e = nightsBetween(axisStart, c.incoming_check_out);
    const startIdx = Math.max(0, s);
    const endIdx = Math.min(total, Math.max(e, s + 1)); // at least one cell wide
    if (endIdx <= startIdx) continue;
    out.push({ id: c.id, roomId: c.room_id, startIdx, span: endIdx - startIdx });
  }
  return out;
}
