"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck } from "lucide-react";
import type { ActiveBooking, RoomRow } from "@/lib/bookings";
import type { BookingSource } from "@/lib/database.types";
import {
  BUFFER_COLS,
  BUFFER_ROWS,
  COL_W,
  DAYS_AFTER,
  DAYS_BEFORE,
  FALLBACK_COLS,
  FALLBACK_ROWS,
  HEADER_H,
  LABEL_W,
  ROW_H,
  barsForRoom,
  buildDays,
  colOf,
  computeWindow,
  conflictSegments,
  roomTodayStatus,
  type ConflictLike,
} from "@/lib/timeline";
import { cn, formatINR } from "@/lib/utils";

/** Per-room override lookups the grid renders (bookings drive the bars). */
export interface RoomBucket {
  bookings: ActiveBooking[];
  blocked: Set<string>;
  price: Map<string, number>;
  note: Set<string>;
}

/** Muted channel color per source (ch-* tokens only — never a raw hex). */
const SOURCE_BAR: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface TimelineGridProps {
  rooms: RoomRow[];
  buckets: Map<string, RoomBucket>;
  conflicts: ConflictLike[];
  today: string;
  selectionRoom: string | null;
  selection: Set<string>;
  isSelectableCell: (roomId: string, date: string) => boolean;
  onCellPointerDown: (roomId: string, date: string, e: React.PointerEvent) => void;
  onCellPointerEnter: (roomId: string, date: string) => void;
  onTrackPointerMove: (e: React.PointerEvent) => void;
}

/**
 * All-rooms timeline grid (C3) — the tape/Gantt chart. Rooms are rows, days are
 * columns (44px). BOTH axes are virtualized: only the rooms and days in the
 * visible scroll window (+ a small buffer) are mounted, so a 25-room × 60-day
 * property renders a bounded slice rather than 1,500 cells. Sticky left room
 * column + sticky top date header; a sage "today" line; bookings as channel-
 * colored bars linking to the detail; blocked = dashed, notes = a dot; an open
 * OTA conflict shows a red marker linking to the resolve flow.
 */
export function TimelineGrid({
  rooms,
  buckets,
  conflicts,
  today,
  selectionRoom,
  selection,
  isSelectableCell,
  onCellPointerDown,
  onCellPointerEnter,
  onTrackPointerMove,
}: TimelineGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ left: 0, top: 0 });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  const days = useMemo(() => buildDays(today, DAYS_BEFORE, DAYS_AFTER), [today]);
  const total = days.length;
  const axisStart = days[0];
  const todayIdx = colOf(axisStart, today, total);
  const trackW = total * COL_W;

  // Measure the viewport so the window tracks real size (ResizeObserver may be
  // absent in jsdom — fall back to the constant counts then).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewport({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const colWin = computeWindow(scroll.left, Math.max(0, viewport.w - LABEL_W), COL_W, total, FALLBACK_COLS, BUFFER_COLS);
  const rowWin = computeWindow(scroll.top, Math.max(0, viewport.h - HEADER_H), ROW_H, rooms.length, FALLBACK_ROWS, BUFFER_ROWS);

  const cols = useMemo(
    () => Array.from({ length: colWin.count }, (_, i) => colWin.start + i),
    [colWin.start, colWin.count],
  );
  const visibleRooms = rooms.slice(rowWin.start, rowWin.start + rowWin.count);
  const todayVisible = todayIdx >= colWin.start && todayIdx < colWin.start + colWin.count;

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (el) setScroll({ left: el.scrollLeft, top: el.scrollTop });
  }, []);

  const jumpToToday = useCallback(() => {
    const el = scrollRef.current;
    const half = (viewport.w > 0 ? viewport.w - LABEL_W : FALLBACK_COLS * COL_W) / 2;
    const target = Math.max(0, todayIdx * COL_W - half + COL_W / 2);
    if (el) el.scrollLeft = target;
    setScroll((s) => ({ ...s, left: target }));
  }, [todayIdx, viewport.w]);

  return (
    <div className="relative">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        onPointerMove={onTrackPointerMove}
        className="overflow-auto overscroll-contain bg-canvas"
        style={{ height: "calc(100dvh - 196px)" }}
        role="grid"
        aria-label="All rooms timeline"
      >
        <div style={{ width: LABEL_W + trackW }}>
          {/* ── Sticky date header ─────────────────────────────────────────── */}
          <div className="sticky top-0 z-30 flex bg-canvas" style={{ height: HEADER_H }}>
            <div className="sticky left-0 z-40 shrink-0 border-b border-r border-hairline bg-canvas" style={{ width: LABEL_W }} />
            <div className="relative border-b border-hairline" style={{ width: trackW, height: HEADER_H }}>
              {cols.map((c) => {
                const date = days[c];
                const isToday = c === todayIdx;
                const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
                const dom = Number(date.slice(8, 10));
                return (
                  <div
                    key={date}
                    className="absolute top-0 flex flex-col items-center justify-end pb-1.5"
                    style={{ left: c * COL_W, width: COL_W, height: HEADER_H }}
                  >
                    {(dom === 1 || c === colWin.start) && (
                      <span className="absolute left-1 top-1 whitespace-nowrap text-[11px] font-medium text-ink-2">
                        {MONTH_SHORT[Number(date.slice(5, 7)) - 1]}
                      </span>
                    )}
                    <span className={cn("text-[10px] leading-none", isToday ? "text-sage" : "text-ink-3")}>{WEEKDAY[dow]}</span>
                    <span
                      className={cn(
                        "mt-1 flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-medium leading-none",
                        isToday ? "bg-sage text-surface" : "text-ink",
                      )}
                    >
                      {dom}
                    </span>
                  </div>
                );
              })}
              {todayVisible && (
                <div
                  data-testid="timeline-today-line"
                  data-col={todayIdx}
                  aria-hidden
                  className="pointer-events-none absolute bottom-0 top-0 z-10 w-[2px] bg-sage"
                  style={{ left: todayIdx * COL_W + COL_W / 2 - 1 }}
                />
              )}
            </div>
          </div>

          {/* ── Virtualized room rows ──────────────────────────────────────── */}
          <div style={{ height: rowWin.start * ROW_H }} aria-hidden />
          {visibleRooms.map((room) => {
            const bucket = buckets.get(room.id) ?? emptyBucket;
            const bars = barsForRoom(bucket.bookings, axisStart, total).filter(
              (b) => b.startIdx < colWin.start + colWin.count && b.startIdx + b.span > colWin.start,
            );
            const roomConflicts = conflictSegments(conflicts, axisStart, total).filter(
              (s) => s.roomId === room.id && s.startIdx < colWin.start + colWin.count && s.startIdx + s.span > colWin.start,
            );
            const status = roomTodayStatus(bucket.bookings, today);

            return (
              <div key={room.id} className="flex border-b border-hairline" style={{ height: ROW_H }} data-room-row={room.id}>
                {/* Sticky left room label */}
                <div
                  className="sticky left-0 z-20 flex shrink-0 flex-col justify-center gap-1 border-r border-hairline bg-surface px-3"
                  style={{ width: LABEL_W }}
                >
                  <p className="truncate text-[13px] font-medium text-ink">{room.name}</p>
                  <span
                    className={cn(
                      "w-fit rounded-pill px-1.5 py-0.5 text-[10px] font-medium",
                      status === "booked" ? "bg-surface-muted text-ink-2" : "bg-sage-bg text-sage",
                    )}
                  >
                    {status === "booked" ? "Booked today" : "Available"}
                  </span>
                </div>

                {/* Day track */}
                <div className="relative" style={{ width: trackW }}>
                  {cols.map((c) => {
                    const date = days[c];
                    const hasBar = bars.some((b) => c >= b.startIdx && c < b.startIdx + b.span);
                    if (hasBar) return null; // the bar covers this cell

                    const selectable = isSelectableCell(room.id, date);
                    const selected = selectionRoom === room.id && selection.has(date);
                    const blocked = bucket.blocked.has(date);
                    const past = date < today;
                    const isToday = date === today;
                    const price = bucket.price.get(date) ?? room.default_price;

                    return (
                      <div
                        key={date}
                        data-room={room.id}
                        data-date={date}
                        data-selectable={selectable ? "1" : undefined}
                        role="gridcell"
                        className={cn(
                          "absolute top-0 flex flex-col items-center justify-center border-r border-hairline/60 text-[9px]",
                          selected
                            ? "bg-ink text-surface"
                            : blocked
                              ? "border border-dashed border-ink-3 bg-surface-muted text-ink-3"
                              : past
                                ? "bg-past-fill text-ink-3"
                                : isToday
                                  ? "bg-sage-tint text-ink"
                                  : "bg-surface text-ink-3",
                          selectable && "cursor-pointer touch-none",
                        )}
                        style={{ left: c * COL_W, width: COL_W, height: ROW_H }}
                        onPointerDown={selectable ? (e) => onCellPointerDown(room.id, date, e) : undefined}
                        onPointerEnter={selectable ? () => onCellPointerEnter(room.id, date) : undefined}
                      >
                        {!selected && !blocked && !past && (
                          <span className="leading-none">{formatINR(price, true)}</span>
                        )}
                        {bucket.note.has(date) && (
                          <span aria-hidden className="absolute right-1 top-1 h-[5px] w-[5px] rounded-full bg-ink-3" />
                        )}
                      </div>
                    );
                  })}

                  {/* Booking bars */}
                  {bars.map((b) => (
                    <Link
                      key={b.booking.id}
                      href={`/bookings/${b.booking.id}`}
                      data-booking={b.booking.id}
                      data-col={b.startIdx}
                      className={cn(
                        "absolute top-[8px] flex items-center overflow-hidden rounded-[6px] px-2 text-[11px] font-medium text-surface",
                        SOURCE_BAR[b.booking.source],
                        b.clippedStart && "rounded-l-none",
                        b.clippedEnd && "rounded-r-none",
                      )}
                      style={{ left: b.startIdx * COL_W + 2, width: b.span * COL_W - 4, height: ROW_H - 16 }}
                      title={b.booking.guest_name}
                    >
                      <span className="truncate">{b.booking.guest_name}</span>
                    </Link>
                  ))}

                  {/* Open OTA conflict markers */}
                  {roomConflicts.map((s) => (
                    <Link
                      key={s.id}
                      href="/settings/channels"
                      data-testid="timeline-conflict"
                      aria-label="Sync conflict — resolve"
                      className="absolute top-0 z-10 flex items-center justify-center border-2 border-brick bg-brick-tint/80"
                      style={{ left: s.startIdx * COL_W, width: s.span * COL_W, height: ROW_H }}
                    >
                      <AlertTriangle size={16} strokeWidth={1.75} className="text-brick" />
                    </Link>
                  ))}

                  {/* Today line segment (continuous across stacked rows) */}
                  {todayVisible && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute bottom-0 top-0 z-[5] w-[2px] bg-sage/70"
                      style={{ left: todayIdx * COL_W + COL_W / 2 - 1 }}
                    />
                  )}
                </div>
              </div>
            );
          })}
          <div style={{ height: Math.max(0, (rooms.length - rowWin.start - rowWin.count) * ROW_H) }} aria-hidden />
        </div>
      </div>

      {/* Jump-to-today */}
      <button
        type="button"
        onClick={jumpToToday}
        className="absolute bottom-3 right-3 z-40 flex items-center gap-1.5 rounded-pill bg-ink px-3.5 py-2.5 text-[13px] font-medium text-surface shadow-[0_6px_20px_rgba(31,29,27,0.28)] active:scale-95"
      >
        <CalendarCheck size={16} strokeWidth={1.75} />
        Today
      </button>
    </div>
  );
}

const emptyBucket: RoomBucket = { bookings: [], blocked: new Set(), price: new Map(), note: new Set() };
