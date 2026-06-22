/**
 * Channel/source presentation — one source of truth for how a booking's origin
 * is shown across the app (Today card, calendar, booking detail/list).
 *
 * Per 04-UIUX-BRIEF: outcome words in UI copy (never "channel"/"OTA"), and the
 * channel colors are used ONLY as muted dots/stripes — labels stay in ink tones.
 */
import type { BookingSource } from "./database.types";

/** Human label for a booking source — the words shown to the owner. */
export const SOURCE_LABEL: Record<BookingSource, string> = {
  walk_in: "Walk-in",
  call: "Call",
  direct: "Direct",
  airbnb: "Airbnb",
  booking: "Booking.com",
  agoda: "Agoda",
  mmt: "MakeMyTrip",
};

/** Muted channel fill color as a Tailwind token (dots and stripes only). */
export const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};
