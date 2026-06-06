/**
 * node-ical wrapper — SERVER ONLY (imports node-ical, uses fetch). Turns an OTA
 * feed into the minimal ParsedEvent[] the pure planner reasons over. Kept apart
 * from import.ts so the planner stays pure + unit-testable without node-ical.
 *
 * Dates: OTA room feeds use DTSTART/DTEND;VALUE=DATE (all-day, half-open). node-
 * ical builds those as LOCAL midnight with `dateOnly = true` (see ical.js
 * dateParameter), so we read LOCAL Y/M/D to recover the exact calendar date on
 * any server timezone. A missing DTEND means a single night → start + 1 day.
 */
import ical from "node-ical";
import type { ParsedEvent } from "./import";
import { addDays } from "@/lib/utils";

/** Max time to wait on an OTA feed before giving up (records a sync_error). */
const FETCH_TIMEOUT_MS = 15_000;
/** Don't ingest an absurdly large feed. */
const MAX_FEED_BYTES = 5 * 1024 * 1024;

type IcalDate = Date & { dateOnly?: boolean };

/** Recover "yyyy-MM-dd" from a node-ical date (local for all-day, UTC for datetime). */
export function icalDateToYMD(d: IcalDate): string {
  if (d.dateOnly) {
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, "0");
    const day = `${d.getDate()}`.padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return d.toISOString().slice(0, 10);
}

/** node-ical SUMMARY may be a string or { val, params }. Reduce to a trimmed string. */
function summaryText(s: unknown): string | undefined {
  if (typeof s === "string") return s.trim() || undefined;
  if (s && typeof s === "object" && "val" in s) {
    const v = (s as { val?: unknown }).val;
    return typeof v === "string" ? v.trim() || undefined : undefined;
  }
  return undefined;
}

/**
 * Parse already-fetched iCal text into ParsedEvents. Drops non-VEVENTs, cancelled
 * events, and zero/negative-length ranges. A UID-less event gets a stable derived
 * key (dates+summary) so re-syncs stay idempotent.
 */
export function parseICalText(text: string): ParsedEvent[] {
  const data = ical.sync.parseICS(text);
  const events: ParsedEvent[] = [];

  for (const value of Object.values(data)) {
    if (!value || typeof value !== "object") continue;
    if ((value as { type?: string }).type !== "VEVENT") continue;
    const ev = value as ical.VEvent;
    if (ev.status === "CANCELLED") continue;
    if (!ev.start) continue;

    const checkIn = icalDateToYMD(ev.start as IcalDate);
    const checkOut = ev.end ? icalDateToYMD(ev.end as IcalDate) : addDays(checkIn, 1);
    if (checkOut <= checkIn) continue; // guard malformed ranges

    const summary = summaryText(ev.summary);
    const uid = ev.uid && typeof ev.uid === "string" ? ev.uid : `derived-${checkIn}-${checkOut}-${summary ?? ""}`;
    events.push({ uid, checkIn, checkOut, summary });
  }

  return events;
}

/** Fetch an OTA feed and parse it. Throws on network / HTTP / size errors. */
export async function fetchAndParseFeed(url: string): Promise<ParsedEvent[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "StayDocs/1.0 (+https://staydocs.in)", Accept: "text/calendar, text/plain, */*" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Feed returned ${res.status}`);
    const text = await res.text();
    if (text.length > MAX_FEED_BYTES) throw new Error("Feed too large");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't a calendar feed");
    return parseICalText(text);
  } finally {
    clearTimeout(timer);
  }
}
