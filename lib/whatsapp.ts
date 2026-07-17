/**
 * WhatsApp daily-summary — the pure core + one source of truth (02-TRD §5,
 * docs/05 §6, 03-APP-FLOW Flow D). No I/O, no React, no server-only imports, so
 * it's safe in the browser (the live preview), the server actions, and the cron.
 *
 * The body the owner sees in the preview is built by the SAME functions the cron
 * feeds to the BSP, so the preview is guaranteed to match what's sent. The fixed
 * approved template carries the per-day lines in variable {{3}}; we never let the
 * owner edit the wording (03-APP-FLOW Flow D), only time / recipients / on-off.
 */
import type { BookingSource } from "./database.types";
import { formatDateIN } from "./utils";

// ── Constants ─────────────────────────────────────────────────────────────────

/** Default send time (IST). Owner can change it; v1 cron fires once at ~08:00. */
export const WA_DEFAULT_SEND_TIME = "08:00";
export const WA_TIMEZONE = "Asia/Kolkata";

/**
 * The approved Utility template (02-TRD §5). `{{1}}` = property, `{{2}}` = date,
 * `{{3}}` = the multi-line body. The BSP renders this from the variables we send;
 * `renderFullMessage` reproduces it locally so the preview is identical.
 */
export const WA_TEMPLATE = "Good morning {{1}}. StayDocs summary for {{2}}:\n{{3}}\n— StayDocs";

// ── Types ───────────────────────────────────────────────────────────────────

export interface WaSettings {
  enabled: boolean;
  /** "HH:MM" 24h local time. */
  send_time_local: string;
  timezone: string;
}

export interface WaRecipient {
  id: string;
  name: string | null;
  phone_e164: string;
  active: boolean;
}

/**
 * The booking facts a summary line needs. Structurally satisfied by an
 * `ActiveBooking` plus its room name. Guest phone is included so staff can call
 * the guest directly; guest email still never reaches the body.
 */
export interface SummaryBooking {
  guest_name: string;
  guest_phone: string | null;
  total_guests: number | null;
  room_name: string;
  check_in: string;
  check_out: string;
  total_amount: number | null;
  paid_amount: number | null;
  complimentary_breakfast?: boolean | null;
}

/** The three template variables, in order, ready for the BSP. */
export type WaTemplateVariables = [property: string, date: string, body: string];

// ── Body builder (the format owner + recipient both see) ────────────────────

/** Plain Indian-grouped rupee amount WITHOUT the symbol — slots into "₹{x}". */
function rupees(amount: number | null): string {
  return new Intl.NumberFormat("en-IN").format(Math.max(0, Math.round(amount ?? 0)));
}

/** Today's relevant bookings, split into arrivals and departures (half-open). */
export function relevantBookings(
  bookings: SummaryBooking[],
  today: string,
): { arrivals: SummaryBooking[]; departures: SummaryBooking[] } {
  return {
    arrivals: bookings.filter((b) => b.check_in === today),
    departures: bookings.filter((b) => b.check_out === today),
  };
}

/** "2 check-ins · 1 check-out today" — singular/plural per count. */
export function summaryHeader(checkIns: number, checkOuts: number): string {
  const ins = `${checkIns} ${checkIns === 1 ? "check-in" : "check-ins"}`;
  const outs = `${checkOuts} ${checkOuts === 1 ? "check-out" : "check-outs"}`;
  return `${ins} · ${outs} today`;
}

/**
 * One booking line:
 *   • {guest}[ — {phone}] — {n} guests — Room {room} — In {in} / Out {out} — Paid ₹{paid} / Pending ₹{pending}[ · Breakfast incl.]
 */
export function bookingLine(b: SummaryBooking): string {
  const guests = b.total_guests ?? 1;
  const guestWord = guests === 1 ? "guest" : "guests";
  const total = b.total_amount ?? 0;
  const paid = b.paid_amount ?? 0;
  const pending = Math.max(0, total - paid);
  const breakfast = b.complimentary_breakfast ? " · Breakfast incl." : "";
  const phone = b.guest_phone?.trim() ? ` — ${formatPhoneDisplay(b.guest_phone.trim())}` : "";
  return (
    `• ${b.guest_name}${phone} — ${guests} ${guestWord} — Room ${b.room_name} — ` +
    `In ${formatDateIN(b.check_in)} / Out ${formatDateIN(b.check_out)} — ` +
    `Paid ₹${rupees(paid)} / Pending ₹${rupees(pending)}${breakfast}`
  );
}

/**
 * The full body ({{3}}): header sentence, then a bullet-prefixed entry per
 * arrival then per departure, space-joined into ONE line — WhatsApp's Cloud API
 * rejects newline/tab characters inside a template parameter value, so this must
 * stay newline-free even though the static template around it isn't. A quiet day
 * still gets a friendly one-liner so the owner knows the summary ran (they opted
 * into a daily message).
 */
export function buildSummaryBody(bookings: SummaryBooking[], today: string): string {
  const { arrivals, departures } = relevantBookings(bookings, today);
  const header = summaryHeader(arrivals.length, departures.length);
  if (arrivals.length === 0 && departures.length === 0) {
    return `${header}. No arrivals or departures today.`;
  }
  const lines = [...arrivals, ...departures].map(bookingLine);
  return `${header}. ${lines.join(" ")}`;
}

/** The three BSP variables for a property on a given day. */
export function summaryVariables(
  propertyName: string,
  today: string,
  bookings: SummaryBooking[],
): WaTemplateVariables {
  return [propertyName, formatDateIN(today, true), buildSummaryBody(bookings, today)];
}

/**
 * Reproduce the exact message the recipient sees on WhatsApp from the three
 * variables — the same text the approved template renders on the BSP side. The
 * preview card shows this so "preview matches sent" is true by construction.
 */
export function renderFullMessage(variables: WaTemplateVariables): string {
  const [property, date, body] = variables;
  return WA_TEMPLATE.replace("{{1}}", property).replace("{{2}}", date).replace("{{3}}", body);
}

// ── Phone validation (Indian E.164) ─────────────────────────────────────────

/**
 * Normalise a typed Indian number to strict E.164 (+91 then a 10-digit mobile
 * starting 6–9), or null if it can't be. Accepts spaces, dashes, a leading 0,
 * a leading 91, or an existing +91.
 */
export function normalizePhoneE164(raw: string): string | null {
  const digits = (raw ?? "").replace(/[^\d]/g, "");
  let local = digits;
  if (local.length === 12 && local.startsWith("91")) local = local.slice(2);
  else if (local.length === 11 && local.startsWith("0")) local = local.slice(1);
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return `+91${local}`;
}

/** True if already strict +91 E.164. */
export function isValidE164(phone: string): boolean {
  return /^\+91[6-9]\d{9}$/.test(phone ?? "");
}

/** Pretty form for display: "+91 98765 43210". */
export function formatPhoneDisplay(phone: string): string {
  if (!isValidE164(phone)) return phone;
  const local = phone.slice(3);
  return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
}

// ── Send-time options for the picker ────────────────────────────────────────

/** Half-hour options 06:00–11:00 for the send-time picker (default 08:00). */
export function sendTimeOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  for (let h = 6; h <= 11; h++) {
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
export function toSendTimeValue(time: string | null | undefined): string {
  if (!time) return WA_DEFAULT_SEND_TIME;
  return time.slice(0, 5);
}

// ── Source dot tokens (muted, dots only — 04-UIUX-BRIEF) ────────────────────

export const WA_SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

// ── Demo data (the sales preview, 03-APP-FLOW Flow E) ───────────────────────

/** A demo property name for the preview's {{1}} when there's no real account. */
export const WA_DEMO_PROPERTY = "Sea Breeze Homestay";
