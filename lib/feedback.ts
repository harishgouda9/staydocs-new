/**
 * Guest feedback requests — the pure core (docs/12 P5 Part C). No I/O, no React,
 * no server-only imports, so it is safe in the browser (the live preview), the
 * server actions, and the cron.
 *
 * Exactly the discipline lib/whatsapp.ts uses: the message the owner previews is
 * built by the SAME function the cron feeds to the BSP, so the preview cannot
 * drift from what is actually delivered.
 *
 * This is a SEPARATE approved template from the daily summary — a review request
 * is different content, so it needs its own approval before anything sends
 * (docs/12 P5, and the runbook note). Until then the whole path is inert.
 */
import type { BookingSource } from "./database.types";

// ── Constants ─────────────────────────────────────────────────────────────────

/** Default checkout-day send time (IST) — late morning, after most checkouts. */
export const FEEDBACK_DEFAULT_SEND_TIME = "11:00";
export const FEEDBACK_TIMEZONE = "Asia/Kolkata";

/**
 * The approved template. `{{1}}` = property, `{{2}}` = guest, `{{3}}` = review
 * link. `renderFeedbackMessage` reproduces it locally so the preview is identical
 * to what the BSP renders.
 */
export const FEEDBACK_TEMPLATE =
  "Thank you for staying with {{1}}, {{2}}. If you enjoyed your stay, would you leave us a review? {{3}}";

/**
 * Only guests WE hosted directly are asked. Booking sites run their own review
 * flows for their guests — messaging those guests ourselves would duplicate the
 * OTA's request and risk the listing's standing.
 */
export const FEEDBACK_SOURCES: readonly BookingSource[] = ["walk_in", "call", "direct"];

export function isFeedbackSource(source: BookingSource): boolean {
  return FEEDBACK_SOURCES.includes(source);
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FeedbackSettings {
  enabled: boolean;
  /** "HH:MM" 24h local time. */
  send_time_local: string;
  google_review_url: string | null;
  timezone: string;
}

/** The three template variables, in order, ready for the BSP. */
export type FeedbackVariables = [property: string, guest: string, link: string];

/** A checked-out booking the cron may ask for feedback about. */
export interface FeedbackCandidate {
  bookingId: string;
  guestName: string;
  guestPhone: string | null;
  source: BookingSource;
  checkOut: string;
  feedbackOptIn: boolean;
}

export interface FeedbackLogRow {
  id: string;
  guest_ref: string;
  send_date: string;
  status: string;
  error: string | null;
}

// ── Message building ──────────────────────────────────────────────────────────

/**
 * The guest's first name — the message is a thank-you, not a record lookup, so it
 * addresses them the way a host would. Falls back to a neutral "there" rather than
 * rendering an empty slot.
 */
export function guestFirstName(fullName: string): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  return first.length > 0 ? first : "there";
}

/** The three BSP variables for one guest. */
export function feedbackVariables(
  propertyName: string,
  guestName: string,
  reviewUrl: string,
): FeedbackVariables {
  return [propertyName, guestFirstName(guestName), reviewUrl];
}

/**
 * Reproduce the exact message the guest sees on WhatsApp from the three variables
 * — the same text the approved template renders on the BSP side, so the preview
 * card is correct by construction.
 */
export function renderFeedbackMessage(variables: FeedbackVariables): string {
  const [property, guest, link] = variables;
  return FEEDBACK_TEMPLATE.replace("{{1}}", property)
    .replace("{{2}}", guest)
    .replace("{{3}}", link);
}

/**
 * A MASKED reference for the log: first name + the last 4 digits of the phone.
 * The settings screen renders this, so the full number never reaches the UI or
 * anything downstream of it (02-TRD §7 — no guest PII in what we surface).
 */
export function maskedGuestRef(guestName: string, phone: string | null): string {
  const first = guestFirstName(guestName);
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 4 ? `${first} ····${digits.slice(-4)}` : first;
}

// ── Eligibility (pure — the cron's decision, unit-testable with no DB) ────────

/**
 * Is this booking due a feedback request today? EVERY condition must hold:
 *   - it checked out today (the request goes out on checkout day);
 *   - we hosted the guest directly (walk-in / phone / direct);
 *   - the guest opted in at check-in — consent is explicit, never assumed;
 *   - we have a number to message.
 * Fails closed: anything unknown means no message.
 */
export function isFeedbackDue(candidate: FeedbackCandidate, today: string): boolean {
  return (
    candidate.checkOut === today &&
    isFeedbackSource(candidate.source) &&
    candidate.feedbackOptIn === true &&
    !!candidate.guestPhone?.trim()
  );
}

/** Everyone due today, in one pass. */
export function dueForFeedback(
  candidates: readonly FeedbackCandidate[],
  today: string,
): FeedbackCandidate[] {
  return candidates.filter((c) => isFeedbackDue(c, today));
}

/**
 * Is this property ready to send? Max-only is checked by the caller (it needs the
 * tier); this covers the settings the OWNER controls — on, and pointed somewhere.
 * A missing review link means there is nothing to ask them to open, so we hold.
 */
export function feedbackReady(settings: FeedbackSettings | null): boolean {
  return !!settings?.enabled && !!settings.google_review_url?.trim();
}

// ── Send-time options for the picker ─────────────────────────────────────────

/** Half-hour options 09:00–14:00 — around and after a typical checkout. */
export function feedbackTimeOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  for (let h = 9; h <= 14; h++) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      out.push({ value, label: formatClock(h, m) });
    }
  }
  return out;
}

function formatClock(hour24: number, minute: number): string {
  const period = hour24 < 12 ? "AM" : "PM";
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12}:${String(minute).padStart(2, "0")} ${period}`;
}

/** Normalise a stored time (Postgres "HH:MM:SS") to the picker's "HH:MM". */
export function toFeedbackTimeValue(time: string | null | undefined): string {
  if (!time) return FEEDBACK_DEFAULT_SEND_TIME;
  return time.slice(0, 5);
}

/** A usable https review link, or null. Owner pastes it; we never guess one. */
export function normalizeReviewUrl(raw: string): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? trimmed : null;
  } catch {
    return null;
  }
}
