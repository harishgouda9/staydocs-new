"use client";

import { useEffect, useState } from "react";
import { CalendarList } from "@/components/calendar/CalendarList";
import { Timeline } from "@/components/calendar/Timeline";
import { cn } from "@/lib/utils";

type CalendarView = "vertical" | "timeline";

const STORAGE_KEY = "sd_calendar_view";

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: "vertical", label: "By room" },
  { value: "timeline", label: "Timeline" },
];

/**
 * Calendar tab — a view toggle over two layouts (03-APP-FLOW C1/C3):
 *   "By room"  (vertical)   → the per-room cards / month grid (C2 on tap).
 *   "Timeline" (all rooms)  → the horizontal tape chart across every room (C3).
 * The choice persists to localStorage so the owner reopens to their preferred
 * layout. Read after mount (not in the initial state) to avoid an SSR mismatch.
 */
export function CalendarScreen() {
  const [view, setView] = useState<CalendarView>("vertical");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "vertical" || saved === "timeline") setView(saved);
    } catch {
      // localStorage unavailable (private mode) — stick with the default.
    }
  }, []);

  const choose = (next: CalendarView) => {
    setView(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore — the choice still applies for this session
    }
  };

  return (
    <main className="flex flex-col">
      <div className="px-6 pt-7">
        <h1 className="text-[22px] font-semibold text-ink">Calendar</h1>
        <p className="mt-0.5 text-[13px] text-ink-2">
          {view === "vertical" ? "Tap a room to block dates or set prices." : "Every room across the dates — tap or drag to book."}
        </p>

        <div role="tablist" aria-label="Calendar view" className="mt-4 flex gap-1 rounded-pill bg-surface-muted p-1">
          {VIEWS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              onClick={() => choose(value)}
              className={cn(
                "flex-1 rounded-pill py-2 text-[13px] transition-colors",
                view === value ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {view === "vertical" ? (
        <div className="px-6 pb-7 pt-4">
          <CalendarList />
        </div>
      ) : (
        <div className="pt-3">
          <Timeline />
        </div>
      )}
    </main>
  );
}
