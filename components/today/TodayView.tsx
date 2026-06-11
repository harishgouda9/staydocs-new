"use client";

import { CalendarPlus, RefreshCw } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import type { ActiveBooking } from "@/lib/bookings";
import type { BookingSource } from "@/lib/database.types";
import { formatDateIN, getGreeting, todayIST } from "@/lib/utils";

/**
 * Today (T1) — the hero screen (03-APP-FLOW T1, F5). Real data when signed in,
 * the demo store in demo mode. A skeleton on first load; new bookings appear
 * immediately because the optimistic mutation writes the same query cache.
 */
export function TodayView() {
  const { data, isLoading, isError, refetch } = useBookingsData();
  const today = todayIST();

  return (
    <main className="flex flex-col gap-5 px-6 py-7">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-2">{getGreeting()}</p>
          <h1 className="mt-0.5 text-[22px] font-semibold text-ink">{formatDateIN(today, true)}</h1>
        </div>
        <div className="-mr-1.5 -mt-1">
          <NotificationBell />
        </div>
      </header>

      {isLoading && <TodaySkeleton />}

      {isError && (
        <div className="rounded-card border border-hairline bg-surface p-5 text-center">
          <p className="text-[14px] text-ink-2">We couldn&apos;t load today&apos;s bookings.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
          >
            <RefreshCw size={15} strokeWidth={1.75} />
            Try again
          </button>
        </div>
      )}

      {data && <TodayContent data={data.bookings} today={today} />}
    </main>
  );
}

function TodayContent({ data, today }: { data: ActiveBooking[]; today: string }) {
  const arrivals = data.filter((b) => b.check_in === today);
  const departures = data.filter((b) => b.check_out === today);
  const stayingTonight = data.filter((b) => b.check_in <= today && b.check_out > today);

  if (data.length === 0) {
    return (
      <div className="rounded-card border border-hairline bg-surface px-5 py-10 text-center">
        <CalendarPlus size={26} strokeWidth={1.75} className="mx-auto text-ink-3" />
        <p className="mt-3 text-[15px] font-medium text-ink">No bookings yet</p>
        <p className="mt-1 text-[13px] text-ink-2">Tap the + below to add your first booking.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-3">
        <Stat value={arrivals.length} label="Checking in" />
        <Stat value={departures.length} label="Checking out" />
        <Stat value={stayingTonight.length} label="Staying tonight" />
      </div>

      <Section title="Checking in today" bookings={arrivals} empty="No arrivals today." />
      <Section title="Checking out today" bookings={departures} empty="No departures today." />
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-card border border-hairline bg-surface px-3 py-3 text-center">
      <p className="text-[22px] font-semibold text-ink">{value}</p>
      <p className="mt-0.5 text-[12px] text-ink-2">{label}</p>
    </div>
  );
}

function Section({
  title,
  bookings,
  empty,
}: {
  title: string;
  bookings: ActiveBooking[];
  empty: string;
}) {
  return (
    <section>
      <h2 className="mb-2 text-[13px] font-medium text-ink-2">{title}</h2>
      {bookings.length === 0 ? (
        <p className="rounded-card border border-hairline bg-surface px-4 py-4 text-[13px] text-ink-3">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {bookings.map((b) => (
            <BookingRow key={b.id} booking={b} />
          ))}
        </ul>
      )}
    </section>
  );
}

const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

function BookingRow({ booking }: { booking: ActiveBooking }) {
  return (
    <li className="flex items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
      <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-pill ${SOURCE_DOT[booking.source]}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-ink">{booking.guest_name}</p>
        <p className="mt-0.5 text-[13px] text-ink-2">
          {booking.room_name} · {formatDateIN(booking.check_in)} – {formatDateIN(booking.check_out)}
        </p>
      </div>
      {booking._pendingSync ? (
        <span className="text-[12px] text-ink-3">Saved offline</span>
      ) : booking._pending ? (
        <span className="text-[12px] text-ink-3">Saving…</span>
      ) : null}
    </li>
  );
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[68px] animate-pulse rounded-card bg-surface-muted" />
        ))}
      </div>
      <div className="space-y-2">
        <div className="h-4 w-28 animate-pulse rounded-pill bg-surface-muted" />
        <div className="h-[60px] animate-pulse rounded-card bg-surface-muted" />
        <div className="h-[60px] animate-pulse rounded-card bg-surface-muted" />
      </div>
    </div>
  );
}
