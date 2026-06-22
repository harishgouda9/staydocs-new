import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const IST = "Asia/Kolkata";

/** Merge Tailwind classes with conditional logic, de-duplicating conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const inrFull = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * Format an amount as INR with Indian digit grouping.
 *   formatINR(100000)        -> "₹1,00,000"
 *   formatINR(3400, true)    -> "₹3.4K"
 *   formatINR(3000, true)    -> "₹3K"
 */
export function formatINR(amount: number, compact = false): string {
  if (compact) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? "-" : "";
    if (abs >= 1_00_00_000) return `${sign}₹${trimZero(abs / 1_00_00_000)}Cr`;
    if (abs >= 1_00_000) return `${sign}₹${trimZero(abs / 1_00_000)}L`;
    if (abs >= 1_000) return `${sign}₹${trimZero(abs / 1_000)}K`;
    return `${sign}₹${Math.round(abs)}`;
  }
  return inrFull.format(amount);
}

function trimZero(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

type DateInput = string | Date;

/**
 * Whole-day index for a date (UTC-anchored). Total by design: an empty/invalid
 * string or a null/undefined value returns NaN rather than throwing — date fields
 * (e.g. a cleared `type="date"` input) can momentarily hand us those, and a date
 * helper must never crash the screen on them. Callers treat NaN as "no range yet".
 */
function dayIndex(d: DateInput | null | undefined): number {
  if (typeof d === "string") return Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86_400_000);
  if (d instanceof Date) return Math.floor(d.getTime() / 86_400_000);
  return NaN;
}

/**
 * Whole nights between check-in and check-out (half-open [in, out)).
 *   nightsBetween("2026-06-12", "2026-06-14") -> 2
 */
export function nightsBetween(checkIn: DateInput, checkOut: DateInput): number {
  return dayIndex(checkOut) - dayIndex(checkIn);
}

/**
 * Add (or subtract) whole days to a "yyyy-MM-dd" date, returning "yyyy-MM-dd".
 *   addDays("2026-06-05", 1)  -> "2026-06-06"
 *   addDays("2026-06-05", -1) -> "2026-06-04"
 */
export function addDays(date: string, days: number): string {
  const base = dayIndex(date);
  if (!Number.isFinite(base)) return date; // bad input → return it unchanged, never throw
  const ms = (base + days) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Today's date in IST as a "yyyy-MM-dd" string (matches Postgres `date`). */
export function todayIST(): string {
  // en-CA renders ISO-style YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Human date in IST, e.g. "12 Jun" or "12 Jun 2026". */
export function formatDateIN(date: DateInput, withYear = false): string {
  const d = typeof date === "string" ? new Date(`${date.slice(0, 10)}T00:00:00Z`) : date;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST,
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(d);
}

/** "Good morning" / "Good afternoon" / "Good evening" by current IST hour. */
export function getGreeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: IST,
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
