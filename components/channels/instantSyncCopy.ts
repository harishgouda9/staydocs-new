/**
 * Channels-screen copy (docs/12 P4) — one place so the hero, the speed strip and
 * the switch-over confirmation can never drift apart.
 *
 * Owner words only: "instant sync", "calendar link", the real site names. Never
 * Channex / iCal / API / ARI on screen (04-UIUX-BRIEF §3). Sentence case, no
 * emoji, no exclamation marks.
 */
import { DoorOpen, Link2, Zap, type LucideIcon } from "lucide-react";
import { PLAN_MATRIX, rupees } from "@/lib/billing";
import { formatINR } from "@/lib/utils";

export const HERO_TITLE = "Instant sync";
export const HERO_SUBTITLE = "Your rooms update on every site in seconds.";

export interface HeroBenefit {
  icon: LucideIcon;
  text: string;
}

/** The three reasons instant sync is worth turning on. */
export const HERO_BENEFITS: readonly HeroBenefit[] = [
  { icon: Zap, text: "Bookings from Airbnb, Booking.com and Agoda appear instantly" },
  { icon: DoorOpen, text: "A walk-in here blocks the room everywhere in seconds" },
  { icon: Link2, text: "No copying and pasting calendar links" },
];

/**
 * The one hero line the switch-over confirmation reuses (docs/12 P4 step 4) — the
 * owner is mid-decision there, so it repeats the benefit that answers "why bother".
 */
export const SWITCH_BENEFIT = HERO_BENEFITS[1].text;

/** The speed comparison strip — two rows, a dot each, no table. */
export const SPEED_INSTANT = "Instant sync — updates in seconds";
export const SPEED_CALENDAR = "Calendar link — updates every 30 minutes to a few hours";

export const CALENDAR_TITLE = "Calendar link";
export const CALENDAR_HELPER =
  "The simple way — works on every plan, updates on each site's own schedule.";

/**
 * The free-property upsell line. The price is DERIVED from the pricing matrix
 * (lib/billing is the single source of truth, docs/12 P1a) so a price change can
 * never leave stale copy on this screen.
 */
export function upsellLine(): string {
  return `Included with Pro — ${formatINR(rupees(PLAN_MATRIX.pro.monthly))}/month for this property`;
}
