"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useAllBookings } from "@/lib/hooks/useAllBookings";
import {
  filterBookings,
  pageBookings,
  BOOKING_FILTERS,
  type BookingFilter,
} from "@/lib/bookings-list";
import { BookingCard } from "@/components/bookings/BookingCard";
import { Button } from "@/components/ui/Button";
import { cn, todayIST } from "@/lib/utils";

const PAGE_SIZE = 20;

/**
 * B1 — Bookings list (03-APP-FLOW screen B1). Filter chips + search + paged
 * cards. All filtering and paging is client-side on a single fetch; the dataset
 * is bounded (10–25 rooms, a few hundred bookings) so this is the simplest
 * correct design.
 */
export function BookingsList() {
  const { data, isLoading, error } = useAllBookings();
  const [filter, setFilter] = useState<BookingFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  const today = todayIST();
  const filtered = filterBookings(data?.bookings ?? [], filter, today, search);
  const { rows, nextPage } = pageBookings(filtered, page, PAGE_SIZE);
  // Past ~50 rows, let the browser skip layout/paint of off-screen cards
  // (CSS content-visibility) — a no-dep stand-in for windowing at this scale.
  const virtualize = filtered.length > 50;

  const onFilterChange = (f: BookingFilter) => {
    setFilter(f);
    setPage(0);
  };

  const onSearch = (q: string) => {
    setSearch(q);
    setPage(0);
  };

  return (
    <div className="mx-auto w-full max-w-[440px]">
      {/* Sticky header: title + chips + search */}
      <div className="sticky top-0 z-10 bg-canvas px-4 pt-4 pb-2">
        <h1 className="mb-3 text-[22px] font-semibold text-ink">Bookings</h1>

        {/* Filter chips — horizontal scroll, no visible scrollbar */}
        <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {BOOKING_FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => onFilterChange(value)}
              aria-pressed={filter === value}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-[13px] font-medium transition-colors",
                filter === value
                  ? "bg-amber-tint text-amber"
                  : "bg-surface-muted text-ink-2 hover:bg-hairline",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative mt-2">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search guest or room"
            aria-label="Search bookings"
            className={cn(
              "h-input w-full rounded-pill border border-hairline bg-surface pl-9 pr-4",
              "text-[14px] text-ink placeholder:text-ink-3",
              "focus:outline-none focus:ring-2 focus:ring-ink/20",
            )}
          />
        </div>
      </div>

      {/* List content */}
      <div className="px-4 pb-nav pt-3">
        {isLoading ? (
          <SkeletonList />
        ) : error ? (
          <Empty message="Couldn't load bookings. Please try again." />
        ) : rows.length === 0 ? (
          <Empty message={emptyText(filter, search)} />
        ) : (
          <>
            <div className="space-y-3">
              {rows.map((b) => (
                <div
                  key={b.id}
                  className={cn(virtualize && "[content-visibility:auto] [contain-intrinsic-size:auto_112px]")}
                >
                  <BookingCard booking={b} />
                </div>
              ))}
            </div>

            {nextPage !== null && (
              <div className="mt-4">
                <Button variant="secondary" fullWidth onClick={() => setPage(nextPage)}>
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function emptyText(filter: BookingFilter, search: string): string {
  if (search) return "No bookings match that search.";
  switch (filter) {
    case "upcoming":
      return "No upcoming bookings. Tap + to add one.";
    case "today":
      return "No check-ins or stays today.";
    case "past":
      return "No past bookings yet.";
    case "cancelled":
      return "No cancelled bookings.";
    default:
      return "No bookings yet. Tap + to add your first booking.";
  }
}

function Empty({ message }: { message: string }) {
  return <p className="py-12 text-center text-[14px] text-ink-3">{message}</p>;
}

function SkeletonList() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading bookings">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-card border border-hairline bg-surface p-4 space-y-2">
          <div className="h-4 w-2/3 animate-pulse rounded-pill bg-surface-muted" />
          <div className="h-3 w-1/2 animate-pulse rounded-pill bg-surface-muted" />
          <div className="h-3 w-1/3 animate-pulse rounded-pill bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}
