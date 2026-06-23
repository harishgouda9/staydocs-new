"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, RefreshCw, Search, X } from "lucide-react";
import { TopBar } from "@/components/shell/TopBar";
import { BookingCardCompact } from "@/components/today/BookingCardCompact";
import { DemoImportPrompt } from "@/components/today/DemoImportPrompt";
import { Button } from "@/components/ui/Button";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useAllBookings } from "@/lib/hooks/useAllBookings";
import { useAccount } from "@/lib/hooks/useAccount";
import { useAccountActions } from "@/lib/hooks/useAccountActions";
import { searchBookings, todayStats, type TodayStats } from "@/lib/today";
import type { ActiveBooking, RoomRow } from "@/lib/bookings";
import { cn, formatINR, getGreeting, todayIST } from "@/lib/utils";

/**
 * Today (T1) — the hero screen (03-APP-FLOW T1, 04-UIUX-BRIEF §5B). Top → bottom:
 * demo hero (demo only) · greeting · the tappable stats strip (→ /stats) · guest
 * search · a check-in/out toggle · the list for the selected mode. Real data when
 * signed in, the demo store in demo mode — both feed the same components, so the
 * two modes render identically. A skeleton on first load; new bookings appear
 * immediately because the optimistic mutation writes the same query cache.
 */
export function TodayView() {
  const { data, isLoading, isError, refetch } = useBookingsData();
  const today = todayIST();

  return (
    <main className="flex flex-col gap-5 px-6 py-7">
      <TopBar />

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

      {data && <TodayContent rooms={data.rooms} bookings={data.bookings} today={today} />}
    </main>
  );
}

function TodayContent({
  rooms,
  bookings,
  today,
}: {
  rooms: RoomRow[];
  bookings: ActiveBooking[];
  today: string;
}) {
  const { data: account } = useAccount();
  const arrivals = useMemo(() => bookings.filter((b) => b.check_in === today), [bookings, today]);
  const departures = useMemo(() => bookings.filter((b) => b.check_out === today), [bookings, today]);
  const stats = useMemo(() => todayStats(rooms, bookings, today), [rooms, bookings, today]);

  return (
    <div className="flex flex-col gap-4">
      {account?.demo && <DemoHero />}
      {account && !account.demo && <DemoImportPrompt />}
      <GreetingCard
        name={firstName(account?.fullName)}
        arrivals={arrivals.length}
        departures={departures.length}
      />
      <StatsStrip stats={stats} />
      <SearchSection />
      <CheckInOutList arrivals={arrivals} departures={departures} />
      {/* Bottom spacer (96) so the last card clears the FAB + bottom nav. */}
      <div className="h-24" aria-hidden />
    </div>
  );
}

/** First word of a full name (the friendly greeting), or null when unknown (demo). */
function firstName(full?: string | null): string | null {
  const first = full?.trim().split(/\s+/)[0];
  return first ? first : null;
}

// ── 1. Demo hero (demo only) ──────────────────────────────────────────────────

/** Session key so the demo hero stays dismissed until the tab/session ends. */
const DEMO_HERO_DISMISSED = "sd_demo_hero_dismissed";

/**
 * A richer, actionable demo card at the top of Today — the sale, not just a
 * notice. It carries a temporary dismiss (✕) so the owner can clear it for the
 * session while they explore; it returns next visit. Today only — Settings keeps
 * its own persistent account card. Demo bookings are saved on the device now and
 * can be brought into a new account, so the copy says so.
 */
function DemoHero() {
  const { exitDemo } = useAccountActions();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DEMO_HERO_DISMISSED) === "1") setDismissed(true);
    } catch {
      // sessionStorage unavailable — just show it
    }
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DEMO_HERO_DISMISSED, "1");
    } catch {
      // ignore — dismissal still applies for this render
    }
  }

  if (dismissed) return null;

  return (
    <section className="relative rounded-card border border-amber-border bg-beige px-5 py-4">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-pill text-ink-3 hover:bg-amber-tint hover:text-ink-2"
      >
        <X size={18} strokeWidth={1.75} />
      </button>
      <h2 className="text-[16px] font-semibold text-ink">You&apos;re exploring a demo</h2>
      <p className="mt-1 pr-7 text-[13px] text-ink-2">
        Bookings you add are saved on this device. Create a free account to keep them and bring them
        along.
      </p>
      <Button variant="sage" className="mt-3" onClick={() => exitDemo("/signup")}>
        Create free account
      </Button>
    </section>
  );
}

// ── 2. Greeting ───────────────────────────────────────────────────────────────

function GreetingCard({
  name,
  arrivals,
  departures,
}: {
  name: string | null;
  arrivals: number;
  departures: number;
}) {
  const greeting = getGreeting();
  return (
    <section className="rounded-card border border-hairline bg-surface px-5 py-4">
      <h2 className="text-[18px] font-semibold text-ink">
        {name ? `${greeting}, ${name}` : greeting}
      </h2>
      <p className="mt-0.5 text-[13px] text-ink-2">{daySummary(arrivals, departures)}</p>
    </section>
  );
}

function daySummary(arrivals: number, departures: number): string {
  if (arrivals === 0 && departures === 0) return "No arrivals or departures today.";
  const a = `${arrivals} ${arrivals === 1 ? "arrival" : "arrivals"}`;
  const d = `${departures} ${departures === 1 ? "departure" : "departures"}`;
  return `${a} · ${d} today.`;
}

// ── 3. Stats strip — tappable → /stats (14B) ──────────────────────────────────

function StatsStrip({ stats }: { stats: TodayStats }) {
  return (
    <Link
      href="/stats"
      aria-label="View statistics"
      className={cn(
        "block rounded-card border border-hairline bg-surface px-5 py-4",
        "transition-colors hover:bg-surface-muted active:bg-surface-muted",
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-medium text-ink-2">Today at a glance</span>
        <span className="flex items-center gap-0.5 text-[12px] font-medium text-ink-3">
          View details
          <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <StatCol value={`${stats.occupied}/${stats.roomCount}`} label="Rooms taken" />
        <StatCol value={formatINR(stats.revenue, true)} label="Revenue today" />
        <StatCol value={formatINR(stats.pending, true)} label="Pending today" />
      </div>
    </Link>
  );
}

function StatCol({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-[20px] font-semibold leading-tight text-ink">{value}</p>
      <p className="mt-0.5 text-[12px] text-ink-2">{label}</p>
    </div>
  );
}

// ── 4. Search — debounced, by guest name / phone ──────────────────────────────

function SearchSection() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const { data, isLoading } = useAllBookings();

  // Debounce the typed query (~300ms) so we filter once the owner pauses.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const results = useMemo(
    () => searchBookings(data?.bookings ?? [], debounced),
    [data?.bookings, debounced],
  );
  const showResults = debounced.length > 0;

  function clear() {
    setQuery("");
    setDebounced("");
  }

  return (
    <section>
      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.75}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search guests or bookings"
          aria-label="Search guests or bookings"
          className={cn(
            "h-input w-full rounded-pill border border-hairline bg-surface pl-10 pr-10",
            "text-[14px] text-ink placeholder:text-ink-3",
            "focus:outline-none focus:ring-2 focus:ring-ink/20",
          )}
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-surface-muted hover:text-ink-2"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {showResults && (
        <div className="mt-3">
          {isLoading ? (
            <p className="px-1 py-3 text-[13px] text-ink-3">Searching…</p>
          ) : results.length === 0 ? (
            <p className="rounded-card border border-hairline bg-surface px-4 py-4 text-[13px] text-ink-3">
              No bookings match that search.
            </p>
          ) : (
            <ul className="space-y-2">
              {results.map((b) => (
                <li key={b.id}>
                  <BookingCardCompact booking={b} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// ── 5 + 6. Check-in / check-out toggle + the selected list ────────────────────

type Mode = "in" | "out";

function CheckInOutList({
  arrivals,
  departures,
}: {
  arrivals: ActiveBooking[];
  departures: ActiveBooking[];
}) {
  const [mode, setMode] = useState<Mode>("in");
  const list = mode === "in" ? arrivals : departures;
  const empty = mode === "in" ? "No check-ins today" : "No check-outs today";

  return (
    <section className="flex flex-col gap-3">
      {/* Segmented control — active segment is a white pill + ink 600 (design system). */}
      <div
        role="tablist"
        aria-label="Check-ins or check-outs"
        className="flex gap-1 rounded-pill bg-surface-muted p-1"
      >
        <Segment selected={mode === "in"} onClick={() => setMode("in")} label="Check-ins" count={arrivals.length} />
        <Segment selected={mode === "out"} onClick={() => setMode("out")} label="Check-outs" count={departures.length} />
      </div>

      {list.length === 0 ? (
        <p className="rounded-card border border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-3">
          {empty}
        </p>
      ) : (
        <ul className="space-y-2">
          {list.map((b) => (
            <li key={b.id}>
              <BookingCardCompact booking={b} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Segment({
  selected,
  onClick,
  label,
  count,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 rounded-pill py-2 text-[14px] transition-colors",
        selected ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink",
      )}
    >
      {label}
      <span className={cn("text-[13px]", selected ? "text-ink-2" : "text-ink-3")}>({count})</span>
    </button>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className="h-[68px] animate-pulse rounded-card bg-surface-muted" />
      <div className="h-[92px] animate-pulse rounded-card bg-surface-muted" />
      <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
      <div className="h-[44px] animate-pulse rounded-pill bg-surface-muted" />
      <div className="space-y-2">
        <div className="h-[60px] animate-pulse rounded-card bg-surface-muted" />
        <div className="h-[60px] animate-pulse rounded-card bg-surface-muted" />
        <div className="h-[60px] animate-pulse rounded-card bg-surface-muted" />
      </div>
    </div>
  );
}
