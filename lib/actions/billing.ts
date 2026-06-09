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
import { currentUserIsPro } from "@/lib/pro";

export interface ProStatus {
  isPro: boolean;
  /** Active plan, or null when not Pro. */
  plan: string | null;
  /** ISO period end of the active subscription, or null. */
  periodEnd: string | null;
}

const NOT_PRO: ProStatus = { isPro: false, plan: null, periodEnd: null };

/**
 * The current owner's Pro status for display. Uses current_user_is_pro() for the
 * authoritative yes/no, then reads the active row (RLS-scoped SELECT) for the
 * plan + renewal date. Any failure degrades to "not Pro" rather than throwing.
 */
export async function getProStatus(): Promise<ProStatus> {
  try {
    const supabase = await getServerClient();
    const isPro = await currentUserIsPro(supabase);
    if (!isPro) return NOT_PRO;

    const { data } = await supabase
      .from("subscriptions")
      .select("plan,period_end")
      .eq("status", "active")
      .order("period_end", { ascending: false })
      .limit(1)
      .maybeSingle();

    return {
      isPro: true,
      plan: data?.plan ?? null,
      periodEnd: data?.period_end ?? null,
    };
  } catch {
    return NOT_PRO;
  }
}
