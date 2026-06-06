/**
 * OCR contracts + pure logic (03-APP-FLOW Flow C, 02-TRD §4, 05-BACKEND-SCHEMA §5).
 * Client- and server-safe: no server-only imports, so the route, the client hook,
 * and the tests all share one source of truth. The network call + secrets live in
 * `lib/ocr-vision.ts` (server) and `app/api/ocr/scan/route.ts`.
 *
 * Design rules encoded here:
 *  - the free cap returns a soft `capped` outcome, never an error (02-TRD §4);
 *  - a scan is metered only when it actually produced a usable read, so a retry
 *    after a failed scan never double-counts (02-TRD §7 idempotency);
 *  - fields read below 0.7 confidence are flagged for the owner to check.
 */
import { z } from "zod";
import { BOOKING_SOURCES, type BookingInput } from "./bookings";
import type { BookingSource } from "./database.types";
import { addDays, todayIST } from "./utils";

/** Free-tier scans per calendar month (05-BACKEND-SCHEMA §5). Pro = unlimited. */
export const FREE_OCR_CAP = 10;
/** Below this confidence a field gets an amber "check this" dot on the review screen. */
export const LOW_CONFIDENCE = 0.7;
/** Per-user min gap between scans — stops accidental loops (02-TRD §4 cost control). */
export const OCR_RATE_LIMIT_MS = 5_000;
/** Hard decoded-image ceiling on the route (client already compresses to ~1600px). */
export const OCR_MAX_IMAGE_BYTES = 6 * 1024 * 1024;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The vision model is told to return exactly this JSON. Types are enforced (a
 * non-object, or a wrong-typed field, fails the parse → soft fallback to manual);
 * values stay permissive (any missing field is null) so a partial read still
 * succeeds. Date strings are validated in the mapping step, not here, so one
 * malformed date doesn't throw the whole read away.
 */
export const ocrResultSchema = z.object({
  guest_name: z.string().nullish(),
  check_in: z.string().nullish(),
  check_out: z.string().nullish(),
  room_hint: z.string().nullish(),
  total_amount: z.number().nullish(),
  source: z.string().nullish(),
  confidence: z.record(z.string(), z.number()).nullish(),
});

export type OcrResult = z.infer<typeof ocrResultSchema>;

/** The route's serializable response. Every soft outcome is `status`, not a throw. */
export type OcrScanResponse =
  | { status: "ok"; result: OcrResult; remaining: number | null }
  | { status: "capped" }
  | { status: "rate_limited" }
  | { status: "failed"; friendly: string };

/** A read is usable if it captured a name, or both dates — else we fall back to manual. */
export function isResultUsable(r: OcrResult): boolean {
  return Boolean(r.guest_name?.trim()) || Boolean(r.check_in && r.check_out);
}

/**
 * Validate raw model output and decide if it's worth showing. `ok:false` means the
 * UI should drop to manual entry (02-TRD §4) — and the route must NOT meter it.
 */
export function parseOcrResult(raw: unknown): { ok: true; result: OcrResult } | { ok: false } {
  const parsed = ocrResultSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  if (!isResultUsable(parsed.data)) return { ok: false };
  return { ok: true, result: parsed.data };
}

/** Only successful reads count toward the cap — so a retry after a failure is free. */
export function shouldCountScan(parsedOk: boolean): boolean {
  return parsedOk;
}

/** First day of the current month, "yyyy-MM-01" — matches `date_trunc('month', now())`. */
export function currentOcrMonth(now: Date = new Date()): string {
  return `${now.toISOString().slice(0, 7)}-01`;
}

/** True when a free user has hit the cap. Pro skips the check entirely. */
export function isOcrCapped(scanCount: number, isPro: boolean, cap = FREE_OCR_CAP): boolean {
  if (isPro) return false;
  return scanCount >= cap;
}

/** Allow a new scan only once `windowMs` has passed since the last one. */
export function withinRateLimit(
  lastAtMs: number | undefined,
  nowMs: number,
  windowMs = OCR_RATE_LIMIT_MS,
): boolean {
  if (lastAtMs === undefined) return true;
  return nowMs - lastAtMs >= windowMs;
}

// ── Confidence → which fields to flag ─────────────────────────────────────────

/** OCR field → the booking-form field it prefills (room is a hint, not an id). */
const FIELD_TO_FORM: Record<string, string> = {
  guest_name: "guestName",
  check_in: "checkIn",
  check_out: "checkOut",
  total_amount: "totalAmount",
  source: "source",
  room_hint: "roomId",
};

/** Raw OCR field names read below 0.7 — used by tests + diagnostics. */
export function lowConfidenceFields(
  confidence: Record<string, number> | null | undefined,
): string[] {
  if (!confidence) return [];
  return Object.entries(confidence)
    .filter(([, score]) => score < LOW_CONFIDENCE)
    .map(([field]) => field);
}

/** Form field keys to flag with an amber dot on the review screen. */
export function lowConfidenceFieldKeys(
  confidence: Record<string, number> | null | undefined,
): string[] {
  return lowConfidenceFields(confidence)
    .map((f) => FIELD_TO_FORM[f] as string | undefined)
    .filter((k): k is string => Boolean(k));
}

// ── Mapping a read into a prefilled booking form ──────────────────────────────

const SOURCE_ALIASES: Record<string, BookingSource> = {
  airbnb: "airbnb",
  booking: "booking",
  "booking.com": "booking",
  agoda: "agoda",
  mmt: "mmt",
  makemytrip: "mmt",
  direct: "direct",
  website: "direct",
  whatsapp: "direct",
  email: "direct",
  walkin: "walk_in",
  walk_in: "walk_in",
  "walk-in": "walk_in",
  call: "call",
  phone: "call",
};

/** Normalise the model's free-text source to one of our enum values, or undefined. */
export function normalizeSource(s: string | null | undefined): BookingSource | undefined {
  if (!s) return undefined;
  const k = s.trim().toLowerCase();
  if (SOURCE_ALIASES[k]) return SOURCE_ALIASES[k];
  for (const key of Object.keys(SOURCE_ALIASES)) {
    if (k.includes(key)) return SOURCE_ALIASES[key];
  }
  return (BOOKING_SOURCES as readonly string[]).includes(k) ? (k as BookingSource) : undefined;
}

export interface OcrPrefill {
  prefill: Partial<BookingInput>;
  roomHint?: string;
  /** Form field keys (guestName/checkIn/…/roomId) to flag with an amber dot. */
  lowConfidence: string[];
}

/** Turn a validated read into Quick Add defaults + the fields to flag. */
export function ocrToBookingPrefill(r: OcrResult): OcrPrefill {
  const prefill: Partial<BookingInput> = {};
  if (r.guest_name?.trim()) prefill.guestName = r.guest_name.trim();
  if (r.check_in && DATE_RE.test(r.check_in)) prefill.checkIn = r.check_in;
  if (r.check_out && DATE_RE.test(r.check_out)) prefill.checkOut = r.check_out;
  if (typeof r.total_amount === "number" && r.total_amount >= 0) {
    prefill.totalAmount = r.total_amount;
  }
  const source = normalizeSource(r.source);
  if (source) prefill.source = source;

  return {
    prefill,
    roomHint: r.room_hint?.trim() || undefined,
    lowConfidence: lowConfidenceFieldKeys(r.confidence),
  };
}

/**
 * Canned read for the in-person demo — demo mode never calls the network
 * (02-TRD §7). One field (the amount) is deliberately low-confidence so the
 * amber dot shows in the sales flow.
 */
export function demoOcrResult(): OcrResult {
  const today = todayIST();
  return {
    guest_name: "Rohan Patel",
    check_in: addDays(today, 3),
    check_out: addDays(today, 5),
    room_hint: "Sea View",
    total_amount: 5400,
    source: "airbnb",
    confidence: {
      guest_name: 0.96,
      check_in: 0.9,
      check_out: 0.88,
      total_amount: 0.55,
      source: 0.93,
      room_hint: 0.62,
    },
  };
}
