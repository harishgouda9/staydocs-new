/**
 * Billing constants + pure helpers (02-TRD §6, docs/12 P1/P1a). PURE and safe to
 * import from BOTH client and server — NO server-only imports, no secrets. The
 * charge amount lives here as the single source of truth: the server reads it via
 * `planAmountPaise(tier, period)` and never trusts a price sent from the client.
 *
 * Plans are per property. Every property carries a tier (free / pro / max) and,
 * once paid, a billing period (monthly / half_yearly / annual). Razorpay one-time
 * Orders (not subscriptions): the owner pays once, we mark the property active for
 * the period, and we REMIND them before it ends — there is no auto-charge.
 *
 * date-fns is the only import: pure, client-safe date maths for period_end.
 */
import { addMonths } from "date-fns";

/** Paid tiers. 'free' is the absence of a subscription (see lib/tiers.ts). */
export type Tier = "pro" | "max";
/** Billing period. Mirrors the paid values of database.types `PlanType`. */
export type Period = "monthly" | "half_yearly" | "annual";

export const TIERS: readonly Tier[] = ["pro", "max"];
export const PERIODS: readonly Period[] = ["monthly", "half_yearly", "annual"];

/**
 * Pricing matrix in PAISE — the single source of truth for what Razorpay charges
 * (docs/12 P1/P1a). Never hardcode a price anywhere else; derive from here.
 *   Pro:  ₹999/mo   · ₹5,490/6mo  · ₹9,990/yr
 *   Max:  ₹1,499/mo · ₹8,190/6mo  · ₹14,990/yr
 */
export const PLAN_MATRIX: Record<Tier, Record<Period, number>> = {
  pro: { monthly: 99900, half_yearly: 549000, annual: 999000 },
  max: { monthly: 149900, half_yearly: 819000, annual: 1499000 },
};

/** Months in each billing period — drives period_end (1 / 6 / 12) and per-month math. */
export const PERIOD_MONTHS: Record<Period, number> = {
  monthly: 1,
  half_yearly: 6,
  annual: 12,
};

// ── Type guards (used at the server boundary to validate untrusted input) ──────

export function isTier(v: unknown): v is Tier {
  return v === "pro" || v === "max";
}

export function isPeriod(v: unknown): v is Period {
  return v === "monthly" || v === "half_yearly" || v === "annual";
}

// ── Server-authoritative money helpers ────────────────────────────────────────

/** The amount (paise) to charge for a tier × period SKU — server-authoritative. */
export function planAmountPaise(tier: Tier, period: Period): number {
  return PLAN_MATRIX[tier][period];
}

/** Months in a billing period — 1 / 6 / 12. */
export function periodMonths(period: Period): number {
  return PERIOD_MONTHS[period];
}

/**
 * When a period bought at `start` ends — THE period_end the verify route writes.
 * Lives here (not inlined in the route) so the month-length clamping is directly
 * testable: date-fns addMonths clamps a short target month, so 31 Aug + 6 months
 * is 28 Feb, and 31 Jan + 1 month is 28 Feb.
 */
export function periodEnd(start: Date, period: Period): Date {
  return addMonths(start, PERIOD_MONTHS[period]);
}

/**
 * Savings vs paying monthly for the same span, as a whole percent. COMPUTED, never
 * hardcoded (docs/12 P1a). Monthly is the baseline, so it saves 0.
 *   Pro 6-month: (99900×6 − 549000) / (99900×6) ≈ 8%
 *   Max 6-month: (149900×6 − 819000) / (149900×6) ≈ 9%
 *   annual (both): ≈ 17%
 */
export function savingsPercent(tier: Tier, period: Period): number {
  const months = PERIOD_MONTHS[period];
  if (months === 1) return 0;
  const monthlyTotal = PLAN_MATRIX[tier].monthly * months;
  const actual = PLAN_MATRIX[tier][period];
  return Math.round(((monthlyTotal - actual) / monthlyTotal) * 100);
}

/** Back-compat shim — P1a generalizes annualSavingsPercent() → savingsPercent(). */
export function annualSavingsPercent(tier: Tier = "pro"): number {
  return savingsPercent(tier, "annual");
}

/** Whole rupees for a paise amount, for display via formatINR. */
export function rupees(paise: number): number {
  return Math.round(paise / 100);
}

/** Per-month equivalent in whole rupees for a tier × period ("works out to ₹915/month"). */
export function perMonthRupees(tier: Tier, period: Period): number {
  return Math.round(PLAN_MATRIX[tier][period] / PERIOD_MONTHS[period] / 100);
}

// ── Display metadata (owner words, sentence case, no jargon — 04-UIUX-BRIEF) ────

/** Per-period labels for the paywall: the 3-segment control + the price unit. */
export const PERIOD_META: Record<Period, { label: string; segment: string; unit: string }> = {
  monthly: { label: "Monthly", segment: "Monthly", unit: "/month" },
  half_yearly: { label: "6 months", segment: "6 months", unit: "/ 6 months" },
  annual: { label: "Annual", segment: "Annual", unit: "/ year" },
};

/**
 * Per-tier card copy. Outcome words only — never "channel", "iCal", "OCR", "PWA"
 * (04-UIUX-BRIEF §3). Only working features are listed. Max adds guest feedback and
 * a bigger property (up to 100 rooms; the enforced per-property cap in lib/tiers.ts).
 */
export const TIER_META: Record<Tier, { name: string; blurb: string; features: string[] }> = {
  pro: {
    name: "Pro",
    blurb: "For one busy property.",
    features: [
      "Up to 25 rooms",
      "Unlimited bookings",
      "Unlimited screenshot reading",
      "Instant sync across your online sites",
      "Daily summary on WhatsApp",
      "Priority support",
    ],
  },
  max: {
    name: "Max",
    blurb: "For a larger property.",
    features: [
      "Everything in Pro",
      "Up to 100 rooms",
      "Guest feedback requests",
      "Priority support",
    ],
  },
};

/** True for a Razorpay TEST key — drives the "no real money" paywall banner. */
export function isTestKey(keyId: string | undefined): boolean {
  return !!keyId?.startsWith("rzp_test_");
}
