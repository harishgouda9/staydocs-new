"use client";

/**
 * Guest feedback settings data (docs/12 P5 Part C) — the ACTIVE property's tier,
 * settings, a recent guest for the live preview, and the sent log.
 *
 * `tier` is THIS property's own (plans are per property), so an owner with a Max
 * property and a Pro one sees the feature on one and the upsell on the other. The
 * server re-checks on every write.
 *
 * Demo mode never touches these tables (docs/05 §8); it returns a not-Max state so
 * the sales upsell renders with a real-looking preview.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { WA_DEMO_PROPERTY } from "@/lib/whatsapp";
import {
  FEEDBACK_DEFAULT_SEND_TIME,
  FEEDBACK_TIMEZONE,
  toFeedbackTimeValue,
  type FeedbackLogRow,
  type FeedbackSettings,
} from "@/lib/feedback";
import type { PlanTier } from "@/lib/database.types";

export interface FeedbackData {
  demo: boolean;
  tier: PlanTier;
  isMax: boolean;
  propertyId: string | null;
  propertyName: string;
  settings: FeedbackSettings;
  /** A name for the preview — the most recent guest, else a neutral placeholder. */
  previewGuestName: string;
  log: FeedbackLogRow[];
}

export const feedbackKeys = {
  all: ["feedback"] as const,
  forProperty: (propertyId: string | null) => ["feedback", propertyId] as const,
};

const DEFAULT_SETTINGS: FeedbackSettings = {
  enabled: false,
  send_time_local: FEEDBACK_DEFAULT_SEND_TIME,
  google_review_url: null,
  timezone: FEEDBACK_TIMEZONE,
};

function demoData(): FeedbackData {
  return {
    demo: true,
    tier: "free",
    isMax: false,
    propertyId: null,
    propertyName: WA_DEMO_PROPERTY,
    settings: { ...DEFAULT_SETTINGS },
    previewGuestName: "Asha",
    log: [],
  };
}

async function propertyTierOf(propertyId: string): Promise<PlanTier> {
  try {
    const { data, error } = await getBrowserClient().rpc("property_tier", {
      p_property_id: propertyId,
    });
    if (error) return "free";
    return data === "pro" || data === "max" ? data : "free";
  } catch {
    return "free";
  }
}

async function fetchFeedbackData(activePropertyId: string): Promise<FeedbackData> {
  if (isDemoMode()) return demoData();

  const supabase = getBrowserClient();
  const tier = await propertyTierOf(activePropertyId);

  const { data: property } = await supabase
    .from("properties")
    .select("id,name")
    .eq("id", activePropertyId)
    .maybeSingle();

  if (!property) {
    return {
      demo: false,
      tier,
      isMax: tier === "max",
      propertyId: null,
      propertyName: "Your property",
      settings: { ...DEFAULT_SETTINGS },
      previewGuestName: "your guest",
      log: [],
    };
  }

  const [settingsRes, logRes, roomsRes] = await Promise.all([
    supabase
      .from("feedback_settings")
      .select("enabled,send_time_local,google_review_url,timezone")
      .eq("property_id", property.id)
      .maybeSingle(),
    supabase
      .from("feedback_log")
      .select("id,guest_ref,send_date,status,error")
      .eq("property_id", property.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("rooms").select("id").eq("property_id", property.id),
  ]);

  // A real recent guest makes the preview concrete. Name only — never the phone.
  let previewGuestName = "your guest";
  const roomIds = (roomsRes.data ?? []).map((r) => r.id);
  if (roomIds.length > 0) {
    const { data: recent } = await supabase
      .from("bookings")
      .select("guest_name")
      .in("room_id", roomIds)
      .neq("status", "cancelled")
      .order("check_out", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (recent?.guest_name) previewGuestName = recent.guest_name;
  }

  const settings: FeedbackSettings = settingsRes.data
    ? {
        enabled: settingsRes.data.enabled,
        send_time_local: toFeedbackTimeValue(settingsRes.data.send_time_local),
        google_review_url: settingsRes.data.google_review_url,
        timezone: settingsRes.data.timezone ?? FEEDBACK_TIMEZONE,
      }
    : { ...DEFAULT_SETTINGS };

  return {
    demo: false,
    tier,
    isMax: tier === "max",
    propertyId: property.id,
    propertyName: property.name,
    settings,
    previewGuestName,
    log: (logRes.data ?? []) as FeedbackLogRow[],
  };
}

export function useFeedbackData() {
  const propertyId = useActivePropertyId();
  const demo = isDemoMode();
  return useQuery({
    queryKey: feedbackKeys.forProperty(propertyId),
    queryFn: () => fetchFeedbackData(propertyId ?? ""),
    enabled: demo || !!propertyId,
  });
}
