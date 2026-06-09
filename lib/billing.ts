/**
 * Billing constants + pure helpers (02-TRD §6, docs/05 §7). PURE and safe to
 * import from BOTH client and server — NO server-only imports, no secrets. The
 * charge amount lives here as the single source of truth: the server reads it via
 * `planAmountPaise` and never trusts a price sent from the client.
 *
 * Razorpay one-time Orders (not subscriptions): the owner pays once, we mark Pro
 * active for the period, and we REMIND them before it ends — there is no
 * auto-charge. Copy reflects that everywhere.
 */
export type Plan = "monthly" | "annual";

export interface PlanPricing {
  /** Amount in paise — what Razorpay charges (₹399 → 39900). */
  paise: number;
  /** Whole rupees, for display via formatINR. */
  rupees: number;
  /** Short label, e.g. "Monthly". */
  label: string;
  /** Period suffix shown next to the price, e.g. "/mo". */
  period: string;
}

export const PLAN_PRICING: Record<Plan, PlanPricing> = {
  monthly: { paise: 39900, rupees: 399, label: "Monthly", period: "/mo" },
  annual: { paise: 399000, rupees: 3990, label: "Annual", period: "/yr" },
};

/**
 * Savings of annual vs paying monthly for a year, as a whole percent.
 *   (399×12 − 3990) / (399×12) ≈ 17
 */
export function annualSavingsPercent(): number {
  const monthlyYear = PLAN_PRICING.monthly.rupees * 12;
  return Math.round(((monthlyYear - PLAN_PRICING.annual.rupees) / monthlyYear) * 100);
}

/** The amount (paise) to charge for a plan — server-authoritative. */
export function planAmountPaise(plan: Plan): number {
  return PLAN_PRICING[plan].paise;
}

/**
 * What Pro unlocks — outcome words only, sentence case, no jargon (never say
 * OCR / iCal / channel; 04-UIUX-BRIEF §3). Only working features are listed.
 */
export const PRO_FEATURES: string[] = [
  "Unlimited rooms",
  "Unlimited bookings",
  "Unlimited screenshot reading",
  "Daily summary on WhatsApp",
  "Keep all your online calendars in sync",
  "Priority support",
];

/** True for a Razorpay TEST key — drives the "no real money" paywall banner. */
export function isTestKey(keyId: string | undefined): boolean {
  return !!keyId?.startsWith("rzp_test_");
}
