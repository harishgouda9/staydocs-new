"use client";

import { Ban } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CellState } from "@/lib/calendar";
import type { BookingSource } from "@/lib/database.types";
import { SOURCE_DOT as SOURCE_STRIPE } from "@/lib/sources";

/**
 * One calendar cell — the 9 validated states from 04-UIUX-BRIEF §6 (44×72,
 * radius 6). Purely presentational: it renders whatever `state` it's handed, so
 * the same 9 states are unit-tested in isolation. Roles per the brief:
 *   today   = sage-tint + 2px sage ring (never red, never amber)
 *   selected/range = ink fill, white text
 *   blocked = surface-muted, dashed border, ban icon
 */
const CONTAINER: Record<CellState, string> = {
  spacer: "",
  "past-blank": "bg-past-fill text-ink-3",
  "past-booked": "bg-past-fill text-ink-3",
  available: "border border-hairline bg-surface text-ink",
  "upcoming-booked": "bg-beige text-ink-2",
  today: "bg-sage-tint text-ink ring-2 ring-inset ring-sage",
  selected: "bg-ink text-surface",
  range: "bg-ink text-surface",
  blocked: "border border-dashed border-ink-3 bg-surface-muted text-ink-3",
};

export interface CalendarCellProps {
  state: CellState;
  /** Day-of-month number (omitted for a spacer). */
  day?: number;
  /** Channel source for a booked cell's stripe + initial. */
  source?: BookingSource;
  /** First letter of the guest name, for a booked cell. */
  guestInitial?: string;
  /** Pre-formatted compact price for an available cell, e.g. "₹2.5K". */
  price?: string;
  /** Show the note dot indicator when true. */
  hasNote?: boolean;
  /** Anchor id (set "cal-today" on today) so the ScrollToToday FAB can find it. */
  anchorId?: string;
  /** True when the cell can be tapped/blocked (available/today/blocked). */
  selectable?: boolean;
  /** Tap/Enter handler for a BOOKED cell — opens the guest card (C2). */
  onActivate?: () => void;
  ariaLabel?: string;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerEnter?: (e: React.PointerEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  dataDate?: string;
}

export function CalendarCell({
  state,
  day,
  source,
  guestInitial,
  price,
  hasNote,
  anchorId,
  selectable,
  onActivate,
  ariaLabel,
  onPointerDown,
  onPointerEnter,
  onKeyDown,
  dataDate,
}: CalendarCellProps) {
  if (state === "spacer") {
    return <div aria-hidden className="h-[72px] w-[44px]" />;
  }

  const booked = state === "past-booked" || state === "upcoming-booked";
  const onInk = state === "selected" || state === "range";
  // A cell is interactive when it can be selected (free dates) OR activated (a
  // booked date opens the guest card). The two never overlap.
  const interactive = selectable || !!onActivate;

  return (
    <div
      id={anchorId}
      data-date={dataDate}
      data-state={state}
      data-selectable={selectable ? "1" : undefined}
      role="gridcell"
      aria-label={ariaLabel}
      aria-selected={onInk || undefined}
      tabIndex={interactive ? 0 : undefined}
      onPointerDown={onPointerDown}
      onPointerEnter={onPointerEnter}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (onActivate && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onActivate();
          return;
        }
        onKeyDown?.(e);
      }}
      className={cn(
        "relative flex h-[72px] w-[44px] select-none flex-col items-center justify-center overflow-hidden rounded-cell",
        interactive && "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40",
        selectable && "touch-none",
        CONTAINER[state],
      )}
    >
      {state === "blocked" ? (
        <Ban size={16} strokeWidth={1.75} aria-hidden className="text-ink-3" />
      ) : (
        <span className={cn("text-[14px] font-medium leading-none", state === "upcoming-booked" && "line-through")}>
          {day}
        </span>
      )}

      {state === "available" && price && (
        <span className="mt-1 text-[9px] leading-none text-ink-3">{price}</span>
      )}

      {booked && guestInitial && (
        <span
          className={cn(
            "mt-1.5 flex h-4 w-4 items-center justify-center rounded-pill text-[9px] font-medium text-surface",
            source ? SOURCE_STRIPE[source] : "bg-ch-manual",
            state === "past-booked" && "opacity-40",
          )}
          aria-hidden
        >
          {guestInitial}
        </span>
      )}

      {hasNote && (
        <span
          aria-hidden
          className={cn(
            "absolute right-1 top-1 h-[6px] w-[6px] rounded-full bg-ink-3",
            state === "today" && "ring-1 ring-inset ring-surface",
          )}
        />
      )}

      {booked && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-x-1 bottom-1 h-[3px] rounded-pill",
            source ? SOURCE_STRIPE[source] : "bg-ch-manual",
            state === "past-booked" && "opacity-40",
          )}
        />
      )}
    </div>
  );
}
