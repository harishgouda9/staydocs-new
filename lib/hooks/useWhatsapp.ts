"use client";

/**
 * WhatsApp settings data (WA screen) — the ACTIVE property's plan, settings,
 * recipients, and TODAY's relevant bookings for the live preview. The preview is
 * built from the same columns + the same `buildSummaryBody` the cron uses, so what
 * the owner previews is exactly what gets sent.
 *
 * `isPro` is THIS property's own tier (docs/12 P5), not an account-wide answer:
 * plans are per property, so an owner with a Max property and a Free one must see
 * the upsell while looking at the Free one. The server re-checks on enable.
 *
 * Demo mode never touches these tables (docs/05 §8); it returns a not-Pro state
 * with the demo bookings so the sales preview still renders (03-APP-FLOW Flow E).
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { whatsappKeys } from "./keys";
import { demoLoad } from "@/lib/demo-store";
import { todayIST } from "@/lib/utils";
import {
  WA_DEFAULT_SEND_TIME,
  WA_DEMO_PROPERTY,
  WA_TIMEZONE,
  toSendTimeValue,
  type SummaryBooking,
  type WaRecipient,
  type WaSettings,
} from "@/lib/whatsapp";

export interface WhatsappData {
  demo: boolean;
  isPro: boolean;
  propertyId: string | null;
  propertyName: string;
  settings: WaSettings;
  recipients: WaRecipient[];
  /** Today's arrivals + departures, for the preview. */
  bookings: SummaryBooking[];
}

export { whatsappKeys } from "./keys";

const DEFAULT_SETTINGS: WaSettings = {
  enabled: false,
  send_time_local: WA_DEFAULT_SEND_TIME,
  timezone: WA_TIMEZONE,
};

/**
 * Is THIS property on a paid plan? Reads property_tier() (docs/12 P1), never the
 * account-level current_user_is_pro() — that would unlock the toggle on a Free
 * property just because the owner pays for a different one. Fails closed.
 */
async function propertyIsPaid(propertyId: string): Promise<boolean> {
  try {
    const { data, error } = await getBrowserClient().rpc("property_tier", {
      p_property_id: propertyId,
    });
    if (error) return false;
    return data === "pro" || data === "max";
  } catch {
    return false;
  }
}

function demoData(today: string): WhatsappData {
  const { bookings } = demoLoad(today);
  return {
    demo: true,
    isPro: false,
    propertyId: null,
    propertyName: WA_DEMO_PROPERTY,
    settings: { ...DEFAULT_SETTINGS },
    recipients: [],
    bookings: bookings.map((b) => ({
      guest_name: b.guest_name,
      guest_phone: b.guest_phone,
      total_guests: b.total_guests,
      room_name: b.room_name,
      check_in: b.check_in,
      check_out: b.check_out,
      total_amount: b.total_amount,
      paid_amount: b.paid_amount,
    })),
  };
}

async function fetchWhatsappData(activePropertyId: string): Promise<WhatsappData> {
  const today = todayIST();
  if (isDemoMode()) return demoData(today);

  const supabase = getBrowserClient();
  const isPro = await propertyIsPaid(activePropertyId);

  // The ACTIVE property (docs/12 P3) — never "the owner's first property", which
  // showed and edited the wrong property's summary the moment a second one existed.
  const { data: property } = await supabase
    .from("properties")
    .select("id,name")
    .eq("id", activePropertyId)
    .maybeSingle();

  if (!property) {
    return {
      demo: false,
      isPro,
      propertyId: null,
      propertyName: "Your property",
      settings: { ...DEFAULT_SETTINGS },
      recipients: [],
      bookings: [],
    };
  }

  const [settingsRes, recipientsRes, roomsRes] = await Promise.all([
    supabase.from("whatsapp_settings").select("enabled,send_time_local,timezone").eq("property_id", property.id).maybeSingle(),
    supabase
      .from("whatsapp_recipients")
      .select("id,name,phone_e164,active")
      .eq("property_id", property.id)
      .order("created_at"),
    supabase.from("rooms").select("id,name").eq("property_id", property.id),
  ]);

  const rooms = roomsRes.data ?? [];
  const roomById = new Map(rooms.map((r) => [r.id, r.name]));
  const roomIds = rooms.map((r) => r.id);

  let bookings: SummaryBooking[] = [];
  if (roomIds.length > 0) {
    const { data } = await supabase
      .from("bookings")
      .select("room_id,guest_name,guest_phone,total_guests,check_in,check_out,total_amount,paid_amount,complimentary_breakfast,status")
      .in("room_id", roomIds)
      .neq("status", "cancelled")
      .or(`check_in.eq.${today},check_out.eq.${today}`);
    bookings = (data ?? []).map((b) => ({
      guest_name: b.guest_name,
      guest_phone: b.guest_phone,
      total_guests: b.total_guests,
      room_name: roomById.get(b.room_id) ?? "—",
      check_in: b.check_in,
      check_out: b.check_out,
      total_amount: b.total_amount,
      paid_amount: b.paid_amount,
      complimentary_breakfast: b.complimentary_breakfast,
    }));
  }

  const settings: WaSettings = settingsRes.data
    ? {
        enabled: settingsRes.data.enabled,
        send_time_local: toSendTimeValue(settingsRes.data.send_time_local),
        timezone: settingsRes.data.timezone ?? WA_TIMEZONE,
      }
    : { ...DEFAULT_SETTINGS };

  return {
    demo: false,
    isPro,
    propertyId: property.id,
    propertyName: property.name,
    settings,
    recipients: (recipientsRes.data ?? []) as WaRecipient[],
    bookings,
  };
}

export function useWhatsappData() {
  const propertyId = useActivePropertyId();
  const demo = isDemoMode();
  return useQuery({
    queryKey: whatsappKeys.forProperty(propertyId),
    // Demo resolves without a property id; a signed-in read waits for one rather
    // than falling back to "the first property".
    queryFn: () => fetchWhatsappData(propertyId ?? ""),
    enabled: demo || !!propertyId,
  });
}
