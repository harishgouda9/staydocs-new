"use server";

/**
 * WhatsApp daily-summary server actions (02-TRD §5, 03-APP-FLOW Flow D). Manage
 * the on/off toggle, send time, and recipients for the owner's property. Like the
 * other actions, they never throw across the boundary — they return a
 * serializable result the client renders as friendly copy.
 *
 * Pro-gating: turning the summary ON requires an active subscription, re-checked
 * here on the server (never trust the client). Pro is detected via the
 * current_user_is_pro() rpc (ships with billing, 0003); until then it's absent
 * and everyone is treated as free, so enabling returns the upsell. Recipient and
 * time edits aren't gated (harmless until enabled), keeping the action simple.
 *
 * RLS scopes every write to the signed-in owner's property; the cron's log writes
 * use the service role (docs/05 §8), not these actions.
 */
import { getCurrentUser, getServerClient, type TypedSupabaseClient } from "@/lib/supabase";
import { normalizePhoneE164 } from "@/lib/whatsapp";

export type WaActionResult =
  | { ok: true }
  | { ok: false; friendly: string; requiresPro?: boolean };

const PRO_UPSELL = "The daily WhatsApp summary is a Pro feature. Upgrade to turn it on.";

function authFail(): WaActionResult {
  return { ok: false, friendly: "Your session expired. Please sign in again." };
}

/** The signed-in owner's property id (v1 = one property), or null. */
async function ownProperty(supabase: TypedSupabaseClient, ownerId: string): Promise<string | null> {
  const { data } = await supabase
    .from("properties")
    .select("id")
    .eq("owner_id", ownerId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/** Pro = unlimited features. Absent rpc / any error → treated as free. */
async function isProUser(supabase: TypedSupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("current_user_is_pro");
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

/** Turn the daily summary on/off. Enabling is Pro-gated (re-checked here). */
export async function setWhatsappEnabled(enabled: boolean): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  const supabase = await getServerClient();

  if (enabled && !(await isProUser(supabase))) {
    return { ok: false, friendly: PRO_UPSELL, requiresPro: true };
  }

  const propertyId = await ownProperty(supabase, user.id);
  if (!propertyId) return { ok: false, friendly: "Add your property first." };

  const { error } = await supabase
    .from("whatsapp_settings")
    .upsert(
      { property_id: propertyId, enabled, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/** Set the daily send time ("HH:MM", local IST). */
export async function setWhatsappSendTime(time: string): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false, friendly: "Pick a valid time." };

  const supabase = await getServerClient();
  const propertyId = await ownProperty(supabase, user.id);
  if (!propertyId) return { ok: false, friendly: "Add your property first." };

  const { error } = await supabase
    .from("whatsapp_settings")
    .upsert(
      { property_id: propertyId, send_time_local: time, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/** Add a recipient. Validates the number to strict Indian E.164. */
export async function addWhatsappRecipient(input: {
  name?: string;
  phone: string;
}): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();

  const phone = normalizePhoneE164(input.phone);
  if (!phone) {
    return { ok: false, friendly: "Enter a valid Indian mobile number, e.g. 98765 43210." };
  }

  const supabase = await getServerClient();
  const propertyId = await ownProperty(supabase, user.id);
  if (!propertyId) return { ok: false, friendly: "Add your property first." };

  const name = input.name?.trim() || null;
  const { error } = await supabase
    .from("whatsapp_recipients")
    .upsert(
      { property_id: propertyId, name, phone_e164: phone, active: true },
      { onConflict: "property_id,phone_e164" },
    );
  if (error) return { ok: false, friendly: "We couldn't add that number. Please try again." };
  return { ok: true };
}

/** Pause/resume a recipient (kept, not deleted, so history stays). */
export async function setWhatsappRecipientActive(id: string, active: boolean): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  const supabase = await getServerClient();
  // RLS ensures the user can only touch their own property's recipients.
  const { error } = await supabase.from("whatsapp_recipients").update({ active }).eq("id", id);
  if (error) return { ok: false, friendly: "We couldn't update that. Please try again." };
  return { ok: true };
}

/** Remove a recipient. */
export async function removeWhatsappRecipient(id: string): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  const supabase = await getServerClient();
  const { error } = await supabase.from("whatsapp_recipients").delete().eq("id", id);
  if (error) return { ok: false, friendly: "We couldn't remove that. Please try again." };
  return { ok: true };
}
