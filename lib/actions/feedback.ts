"use server";

/**
 * Guest feedback settings — server actions (docs/12 P5 Part C). Manage the
 * on/off toggle, the checkout-day send time, and the review link for ONE property.
 *
 * MAX ONLY, re-checked here on the server (never trust the client): the whole
 * feature gates on THAT property's own tier via property_tier(). propertyTier()
 * fails closed to 'free' on any error, so a property that can't be proven Max
 * simply gets the upsell.
 *
 * Every action takes an EXPLICIT propertyId (docs/12 P3) and proves it belongs to
 * the caller with assertPropertyScope before writing. Never throws across the
 * boundary — returns a serializable result the client renders as friendly copy.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { propertyTier } from "@/lib/tiers";
import { assertPropertyScope } from "@/lib/property-guard";
import { normalizeReviewUrl } from "@/lib/feedback";

export type FeedbackActionResult =
  | { ok: true }
  | { ok: false; friendly: string; requiresMax?: boolean };

const MAX_UPSELL =
  "Guest feedback requests come with Max. Upgrade this property to turn them on.";

function authFail(): FeedbackActionResult {
  return { ok: false, friendly: "Your session expired. Please sign in again." };
}

/**
 * Shared preamble: session → scope → (optionally) the Max gate. Returns the
 * client on success so each action reads one clear happy path.
 */
async function guard(
  propertyId: string,
  requireMax: boolean,
): Promise<
  { ok: true; supabase: Awaited<ReturnType<typeof getServerClient>> } | { ok: false; result: FeedbackActionResult }
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, result: authFail() };

  const supabase = await getServerClient();
  const scope = await assertPropertyScope(supabase, { propertyId });
  if (!scope.ok) return { ok: false, result: { ok: false, friendly: scope.friendly } };

  if (requireMax && (await propertyTier(supabase, propertyId)) !== "max") {
    return { ok: false, result: { ok: false, friendly: MAX_UPSELL, requiresMax: true } };
  }
  return { ok: true, supabase };
}

/**
 * Turn feedback requests on/off. Enabling is Max-gated; turning OFF never is —
 * a property that lost its plan must always be able to stop sending.
 */
export async function setFeedbackEnabled(
  propertyId: string,
  enabled: boolean,
): Promise<FeedbackActionResult> {
  const g = await guard(propertyId, enabled);
  if (!g.ok) return g.result;

  const { error } = await g.supabase
    .from("feedback_settings")
    .upsert(
      { property_id: propertyId, enabled, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/**
 * Set the checkout-day send time ("HH:MM", local IST). NOT tier-gated (scope
 * check only), mirroring the WhatsApp actions: the setting is harmless until
 * enabled — the cron only ever plans Max properties — and gating it would break
 * the save cascade for a property that lost Max and is trying to turn off.
 */
export async function setFeedbackSendTime(
  propertyId: string,
  time: string,
): Promise<FeedbackActionResult> {
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false, friendly: "Pick a valid time." };

  const g = await guard(propertyId, false);
  if (!g.ok) return g.result;

  const { error } = await g.supabase
    .from("feedback_settings")
    .upsert(
      { property_id: propertyId, send_time_local: time, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/**
 * Set (or clear) the review link. An unparseable link is refused here rather than
 * saved and discovered at send time, when the guest is already gone. NOT
 * tier-gated (scope check only) — same reasoning as setFeedbackSendTime: inert
 * until enabled, and the disable path must never be blocked by a lost plan.
 */
export async function setFeedbackReviewUrl(
  propertyId: string,
  rawUrl: string,
): Promise<FeedbackActionResult> {
  const trimmed = (rawUrl ?? "").trim();
  const url = trimmed ? normalizeReviewUrl(trimmed) : null;
  if (trimmed && !url) {
    return { ok: false, friendly: "That doesn't look like a link. Paste the full web address." };
  }

  const g = await guard(propertyId, false);
  if (!g.ok) return g.result;

  const { error } = await g.supabase
    .from("feedback_settings")
    .upsert(
      { property_id: propertyId, google_review_url: url, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}
