"use client";

import Link from "next/link";
import { ChevronRight, DoorOpen } from "lucide-react";
import { CalendarCell } from "@/components/calendar/CalendarCell";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { nightsByDate, resolveCellState, type CellState } from "@/lib/calendar";
import type { ActiveBooking, DayOverride, RoomRow } from "@/lib/bookings";
import { addDays, formatDateIN, todayIST } from "@/lib/utils";

/**
 * Calendars (C1) — every room as a card with a 7-day availability strip, a
 * booked/available count chip, and the next check-in. Tap a card → that room's
 * month calendar (C2). Real data when signed in, the demo store in demo mode.
 */
const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function CalendarList() {
  const { data, isLoading, isError, refetch } = useBookingsData();
  const today = todayIST();

  return (
    <main className="flex flex-col gap-5 px-6 py-7">
      <header>
        <h1 className="text-[22px] font-semibold text-ink">Calendar</h1>
        <p className="mt-0.5 text-[13px] text-ink-2">Tap a room to block dates or set prices.</p>
      </header>

      {isLoading && <ListSkeleton />}

      {isError && (
        <div className="rounded-card border border-hairline bg-surface p-5 text-center">
          <p className="text-[14px] text-ink-2">We couldn&apos;t load your rooms.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
          >
            Try again
          </button>
        </div>
      )}

      {data && data.rooms.length === 0 && (
        <div className="rounded-card border border-hairline bg-surface px-5 py-10 text-center">
          <DoorOpen size={26} strokeWidth={1.75} className="mx-auto text-ink-3" />
          <p className="mt-3 text-[15px] font-medium text-ink">No rooms yet</p>
          <p className="mt-1 text-[13px] text-ink-2">Add a room in settings to see its calendar.</p>
        </div>
      )}

      {data &&
        data.rooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            today={today}
            bookings={data.bookings}
            overrides={data.overrides}
          />
        ))}
    </main>
  );
}

function RoomCard({
  room,
  today,
  bookings,
  overrides,
}: {
  room: RoomRow;
  today: string;
  bookings: ActiveBooking[];
  overrides: DayOverride[];
}) {
  const roomBookings = bookings.filter((b) => b.room_id === room.id);
  const nights = nightsByDate(roomBookings);
  const blocked = new Set(overrides.filter((o) => o.room_id === room.id && o.is_blocked).map((o) => o.date));

  const upcoming = roomBookings
    .filter((b) => b.status !== "cancelled" && b.check_out > today)
    .sort((a, b) => a.check_in.localeCompare(b.check_in));
  const nextCheckIn = upcoming.find((b) => b.check_in >= today);
  const bookedCount = upcoming.length;

  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  return (
    <Link
      href={`/calendar/${room.id}`}
      className="block rounded-card border border-hairline bg-surface p-4 transition-colors hover:border-amber-border hover:bg-amber-tint/30"
    >
      <div className="flex items-center justify-between">
        <p className="text-[16px] font-medium text-ink">{room.name}</p>
        <div className="flex items-center gap-1.5">
          {bookedCount > 0 ? (
            <span className="rounded-pill bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-ink-2">
              {bookedCount} booked
            </span>
          ) : (
            <span className="rounded-pill bg-sage-bg px-2.5 py-1 text-[12px] font-medium text-sage">
              Available
            </span>
          )}
          <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3" />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 justify-items-center gap-1.5">
        {days.map((date) => {
          const booking = nights.get(date) ?? null;
          const state: CellState = resolveCellState({
            date,
            today,
            booking,
            blocked: blocked.has(date),
          });
          const dow = WEEKDAY[mondayLabelIndex(date)];
          return (
            <div key={date} className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-ink-3">{dow}</span>
              <CalendarCell
                state={state}
                day={Number(date.slice(8, 10))}
                source={booking?.source}
                guestInitial={booking ? booking.guest_name.charAt(0).toUpperCase() : undefined}
                ariaLabel={`${formatDateIN(date)} ${state}`}
              />
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[13px] text-ink-2">
        {nextCheckIn
          ? `Next check-in ${formatDateIN(nextCheckIn.check_in)} · ${nextCheckIn.guest_name}`
          : "No upcoming check-ins"}
      </p>
    </Link>
  );
}

/** Monday-first weekday label index (0 = Mon … 6 = Sun). */
function mondayLabelIndex(date: string): number {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return (dow + 6) % 7;
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      {[0, 1].map((i) => (
        <div key={i} className="rounded-card border border-hairline bg-surface p-4">
          <div className="h-4 w-28 animate-pulse rounded-pill bg-surface-muted" />
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, j) => (
              <div key={j} className="h-[72px] animate-pulse rounded-cell bg-surface-muted" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
