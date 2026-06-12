"use client";

/**
 * Profile page data (03-APP-FLOW T1 → Profile) — the owner's name + email, their
 * property (name + location), and plan. Richer than the top bar's `useAccount`
 * (which stays lean for the hot Today path), so it carries its own cache and the
 * plan RPC. Demo mode never touches Supabase (docs/05 §8) → a demo state with the
 * sales property name.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { WA_DEMO_PROPERTY } from "@/lib/whatsapp";

export interface ProfileData {
  demo: boolean;
  fullName: string | null;
  email: string | null;
  propertyName: string | null;
  propertyLocation: string | null;
  isPro: boolean;
}

export const profileKeys = {
  all: ["profile"] as const,
};

async function fetchProfile(): Promise<ProfileData> {
  if (isDemoMode()) {
    return {
      demo: true,
      fullName: null,
      email: null,
      propertyName: WA_DEMO_PROPERTY,
      propertyLocation: "Anjuna",
      isPro: false,
    };
  }

  const supabase = getBrowserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = user?.email ?? null;
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const fullName = (meta.full_name || meta.name || "").trim() || null;

  const [propertyRes, proRes] = await Promise.all([
    supabase.from("properties").select("name,location").order("created_at").limit(1).maybeSingle(),
    supabase.rpc("current_user_is_pro"),
  ]);

  return {
    demo: false,
    fullName,
    email,
    propertyName: propertyRes.data?.name ?? null,
    propertyLocation: propertyRes.data?.location ?? null,
    isPro: proRes.data === true,
  };
}

export function useProfile() {
  return useQuery({ queryKey: profileKeys.all, queryFn: fetchProfile });
}
