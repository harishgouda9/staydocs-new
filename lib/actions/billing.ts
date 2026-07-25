"use server";

/**
 * Read-side billing for the Settings / paywall screens (F9). The Razorpay
 * money path (create-order, verify) lives in route handlers
 * (app/api/razorpay/*) because it needs the Node Razorpay SDK and raw request
 * access — this file is only the RLS-scoped read of the owner's own status.
 *
 * Never throws across the action boundary; returns a serializable shape.
 */
import { getServerClient } from "@/lib/supabase";
import { propertyTier } from "@/lib/tiers";
import type { PlanTier } from "@/lib/database.types";

/** A single property's billing state (per-property model, docs/12 P1). */
export interface PropertyBilling {
  /** free | pro | max. */
  tier: PlanTier;
  isPaid: boolean;
  /** Billing period of the active subscription, or null when free. */
  plan: string | null;
  /** ISO period end of the active subscription, or null when free. */
  periodEnd: string | null;
}

const FREE_BILLING: PropertyBilling = { tier: "free", isPaid: false, plan: null, periodEnd: null };

/**
 * A specific property's billing state for the paywall / (later) the switcher.
 * property_tier() is the authoritative tier; when paid we also read the active
 * row for the period + renewal date. Any failure degrades to free (never throws).
 */
export async function getPropertyBilling(propertyId: string): Promise<PropertyBilling> {
  try {
    const supabase = await getServerClient();
    const tier = await propertyTier(supabase, propertyId);
    if (tier === "free") return FREE_BILLING;

    const { data } = await supabase
      .from("subscriptions")
      .select("plan,period_end")
      .eq("property_id", propertyId)
      .eq("status", "active")
      .order("period_end", { ascending: false })
      .limit(1)
      .maybeSingle();

    return { tier, isPaid: true, plan: data?.plan ?? null, periodEnd: data?.period_end ?? null };
  } catch {
    return FREE_BILLING;
  }
}
