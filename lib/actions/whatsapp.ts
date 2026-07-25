"use server";

/**
 * WhatsApp daily-summary server actions (02-TRD §5, 03-APP-FLOW Flow D). Manage
 * the on/off toggle, send time, and recipients for ONE property. Like the other
 * actions, they never throw across the boundary — they return a serializable
 * result the client renders as friendly copy.
 *
 * Every action takes an EXPLICIT propertyId (docs/12 P3/P5) — the one the screen
 * captured when it opened — and proves it belongs to the caller via
 * assertPropertyScope before writing. They used to resolve "the owner's first
 * property", which silently edited the wrong property's summary the moment an
 * account held two.
 *
 * Plan gating: turning the summary ON requires a paid plan ON THAT PROPERTY,
 * re-checked here on the server (never trust the client). propertyIsPaid() fails
 * closed to free on any error, so enabling on a free property returns the upsell.
 * Recipient and time edits aren't plan-gated (harmless until enabled).
 *
 * RLS scopes every write to the signed-in owner's property; the cron's log writes
 * use the service role (docs/05 §8), not these actions.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { normalizePhoneE164 } from "@/lib/whatsapp";
import { propertyIsPaid } from "@/lib/tiers";
import { assertPropertyScope } from "@/lib/property-guard";

export type WaActionResult =
  | { ok: true }
  | { ok: false; friendly: string; requiresPro?: boolean };

const PRO_UPSELL =
  "The daily WhatsApp summary is a Pro feature. Upgrade this property to turn it on.";

function authFail(): WaActionResult {
  return { ok: false, friendly: "Your session expired. Please sign in again." };
}

/** Turn the daily summary on/off for ONE property. Enabling is plan-gated. */
export async function setWhatsappEnabled(
  propertyId: string,
  enabled: boolean,
): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  const supabase = await getServerClient();

  const scope = await assertPropertyScope(supabase, { propertyId });
  if (!scope.ok) return { ok: false, friendly: scope.friendly };

  // This property's OWN tier — an owner's other Pro property must not unlock it.
  if (enabled && !(await propertyIsPaid(supabase, propertyId))) {
    return { ok: false, friendly: PRO_UPSELL, requiresPro: true };
  }

  const { error } = await supabase
    .from("whatsapp_settings")
    .upsert(
      { property_id: propertyId, enabled, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/** Set the daily send time ("HH:MM", local IST) for ONE property. */
export async function setWhatsappSendTime(
  propertyId: string,
  time: string,
): Promise<WaActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false, friendly: "Pick a valid time." };

  const supabase = await getServerClient();
  const scope = await assertPropertyScope(supabase, { propertyId });
  if (!scope.ok) return { ok: false, friendly: scope.friendly };

  const { error } = await supabase
    .from("whatsapp_settings")
    .upsert(
      { property_id: propertyId, send_time_local: time, updated_at: new Date().toISOString() },
      { onConflict: "property_id" },
    );
  if (error) return { ok: false, friendly: "We couldn't save that. Please try again." };
  return { ok: true };
}

/** Add a recipient to ONE property. Validates the number to strict Indian E.164. */
export async function addWhatsappRecipient(input: {
  propertyId: string;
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
  const scope = await assertPropertyScope(supabase, { propertyId: input.propertyId });
  if (!scope.ok) return { ok: false, friendly: scope.friendly };

  const name = input.name?.trim() || null;
  const { error } = await supabase
    .from("whatsapp_recipients")
    .upsert(
      { property_id: input.propertyId, name, phone_e164: phone, active: true },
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
