"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronLeft, RefreshCw } from "lucide-react";
import { track } from "@/lib/analytics";
import { usePropertyStats } from "@/lib/hooks/useStats";
import {
  resolveRange,
  STATS_RANGES,
  type PropertyStats,
  type SourceStat,
  type StatsRangeKey,
  type TrendPoint,
} from "@/lib/stats";
import type { BookingSource } from "@/lib/database.types";
import { cn, formatINR, todayIST } from "@/lib/utils";

/**
 * Statistics (14B) — occupancy, revenue, ADR and a source breakdown for a chosen
 * date range. Real data when signed in, the demo store in demo mode (both feed the
 * same pure `computeStats`, so the screens match). Back chevron returns to Today.
 */
export function StatsScreen() {
  const today = todayIST();
  const [rangeKey, setRangeKey] = useState<StatsRangeKey>("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const range = useMemo(
    () => resolveRange(rangeKey, today, { start: customStart, end: customEnd }),
    [rangeKey, today, customStart, customEnd],
  );

  const { data, isLoading, isError, refetch } = usePropertyStats(range);

  // Product analytics — the range key ONLY, never guest data (02-TRD §8).
  useEffect(() => {
    track("stats_viewed", { range: rangeKey });
  }, [rangeKey]);

  return (
    <main className="flex flex-col gap-5 px-6 py-7">
      <header className="flex items-center gap-2">
        <Link
          href="/today"
          aria-label="Back"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[22px] font-semibold text-ink">Statistics</h1>
      </header>

      <RangeSelector
        rangeKey={rangeKey}
        onRangeKey={setRangeKey}
        customStart={customStart}
        customEnd={customEnd}
        onCustomStart={setCustomStart}
        onCustomEnd={setCustomEnd}
        max={today}
      />

      {isLoading && <StatsSkeleton />}
      {isError && <StatsError onRetry={() => refetch()} />}
      {data && (data.bookings === 0 ? <StatsEmpty /> : <StatsContent stats={data} />)}
    </main>
  );
}

// ── Range selector (segmented + custom dates) ─────────────────────────────────

function RangeSelector({
  rangeKey,
  onRangeKey,
  customStart,
  customEnd,
  onCustomStart,
  onCustomEnd,
  max,
}: {
  rangeKey: StatsRangeKey;
  onRangeKey: (k: StatsRangeKey) => void;
  customStart: string;
  customEnd: string;
  onCustomStart: (v: string) => void;
  onCustomEnd: (v: string) => void;
  max: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Date range" className="flex gap-1 rounded-pill bg-surface-muted p-1">
        {STATS_RANGES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={rangeKey === key}
            onClick={() => onRangeKey(key)}
            className={cn(
              "flex-1 rounded-pill py-2 text-[13px] transition-colors",
              rangeKey === key
                ? "bg-surface font-semibold text-ink shadow-sm"
                : "font-medium text-ink-2 hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {rangeKey === "custom" && (
        <div className="flex items-end gap-2">
          <DateField label="From" value={customStart} max={max} onChange={onCustomStart} />
          <DateField label="To" value={customEnd} max={max} onChange={onCustomEnd} />
        </div>
      )}
    </div>
  );
}

function DateField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: string;
  max: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex-1 text-[12px] font-medium text-ink-2">
      {label}
      <input
        type="date"
        value={value}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="mt-1 h-input w-full rounded-pill border border-hairline bg-surface px-3 text-[14px] text-ink focus:outline-none focus:ring-2 focus:ring-ink/20"
      />
    </label>
  );
}

// ── Content ───────────────────────────────────────────────────────────────────

function StatsContent({ stats }: { stats: PropertyStats }) {
  return (
    <div className="flex flex-col gap-6">
      <KpiGrid stats={stats} />
      <TrendChart trend={stats.trend} />
      <SourceBreakdown sources={stats.bySource} />
      {/* Bottom spacer (96) so the last card clears the bottom nav. */}
      <div className="h-24" aria-hidden />
    </div>
  );
}

function KpiGrid({ stats }: { stats: PropertyStats }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Kpi label="Occupancy" value={`${stats.occupancyPct}%`} />
      <Kpi label="Revenue" value={formatINR(stats.revenue, true)} />
      <Kpi label="Pending" value={formatINR(stats.pending, true)} amber={stats.pending > 0} />
      <Kpi label="Bookings" value={String(stats.bookings)} />
      <Kpi label="ADR" value={formatINR(stats.adr)} />
      <Kpi label="Check-ins / outs" value={`${stats.checkIns} / ${stats.checkOuts}`} />
    </div>
  );
}

function Kpi({ label, value, amber = false }: { label: string; value: string; amber?: boolean }) {
  return (
    <div className="rounded-card border border-hairline bg-surface px-4 py-3.5">
      <p className="text-[12px] text-ink-2">{label}</p>
      <p className={cn("mt-1 text-[20px] font-semibold text-ink", amber && "text-amber")}>{value}</p>
    </div>
  );
}

// ── Trend (revenue per day/week — lightweight CSS bars) ───────────────────────

function TrendChart({ trend }: { trend: TrendPoint[] }) {
  const max = Math.max(1, ...trend.map((p) => p.value));
  const hasRevenue = trend.some((p) => p.value > 0);

  return (
    <section>
      <h2 className="mb-3 text-[13px] font-medium text-ink-2">Revenue</h2>
      {!hasRevenue ? (
        <p className="rounded-card border border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-3">
          No revenue in this period yet.
        </p>
      ) : (
        <div className="rounded-card border border-hairline bg-surface px-4 pb-3 pt-4">
          <div className="flex h-32 items-end gap-1">
            {trend.map((p) => (
              <div
                key={p.start}
                className="flex flex-1 flex-col justify-end"
                title={`${p.label}: ${formatINR(p.value)}`}
              >
                <div
                  className="w-full rounded-[3px] bg-sage transition-[height] duration-300 motion-reduce:transition-none"
                  style={{ height: `${p.value > 0 ? Math.max(3, Math.round((p.value / max) * 100)) : 0}%` }}
                  aria-hidden
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            {trend.map((p, i) => (
              <span key={p.start} className="flex-1 truncate text-center text-[10px] text-ink-3">
                {axisLabel(trend, i)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Thin out axis labels so a 30-bar month doesn't crowd: ends + a few interior. */
function axisLabel(trend: TrendPoint[], i: number): string {
  const n = trend.length;
  if (n <= 10) return trend[i].label;
  const stride = Math.ceil(n / 6);
  return i === 0 || i === n - 1 || i % stride === 0 ? trend[i].label : "";
}

// ── Source breakdown (channel-colored bars) ───────────────────────────────────

const SOURCE_META: Record<BookingSource, { label: string; dot: string; bar: string }> = {
  walk_in: { label: "Walk-in", dot: "bg-ch-manual", bar: "bg-ch-manual" },
  call: { label: "Call", dot: "bg-ch-manual", bar: "bg-ch-manual" },
  direct: { label: "Direct", dot: "bg-ch-direct", bar: "bg-ch-direct" },
  airbnb: { label: "Airbnb", dot: "bg-ch-airbnb", bar: "bg-ch-airbnb" },
  booking: { label: "Booking.com", dot: "bg-ch-booking", bar: "bg-ch-booking" },
  agoda: { label: "Agoda", dot: "bg-ch-agoda", bar: "bg-ch-agoda" },
  mmt: { label: "MakeMyTrip", dot: "bg-ch-mmt", bar: "bg-ch-mmt" },
};

function SourceBreakdown({ sources }: { sources: SourceStat[] }) {
  const maxRevenue = Math.max(1, ...sources.map((s) => s.revenue));

  return (
    <section>
      <h2 className="mb-3 text-[13px] font-medium text-ink-2">By source</h2>
      {sources.length === 0 ? (
        <p className="rounded-card border border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-3">
          No bookings in this period.
        </p>
      ) : (
        <div className="flex flex-col gap-3 rounded-card border border-hairline bg-surface px-4 py-4">
          {sources.map((s) => (
            <div key={s.source}>
              <div className="flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-1.5 text-ink">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", SOURCE_META[s.source].dot)} aria-hidden />
                  {SOURCE_META[s.source].label}
                </span>
                <span className="text-ink-2">
                  {s.bookings} · {formatINR(s.revenue, true)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-pill bg-surface-muted">
                <div
                  className={cn("h-full rounded-pill", SOURCE_META[s.source].bar)}
                  style={{ width: `${Math.max(4, Math.round((s.revenue / maxRevenue) * 100))}%` }}
                  aria-hidden
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── States ────────────────────────────────────────────────────────────────────

function StatsEmpty() {
  return (
    <div className="rounded-card border border-hairline bg-surface px-5 py-12 text-center">
      <BarChart3 size={26} strokeWidth={1.75} className="mx-auto text-ink-3" />
      <p className="mt-3 text-[15px] font-medium text-ink">No data for this period yet</p>
      <p className="mt-1 text-[13px] text-ink-2">
        Once you have bookings in this range, your numbers show here.
      </p>
    </div>
  );
}

function StatsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-5 text-center">
      <p className="text-[14px] text-ink-2">We couldn&apos;t load your statistics.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
      >
        <RefreshCw size={15} strokeWidth={1.75} />
        Try again
      </button>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[68px] animate-pulse rounded-card bg-surface-muted" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-card bg-surface-muted" />
      <div className="h-32 animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}
