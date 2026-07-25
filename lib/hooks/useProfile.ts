"use client";

/**
 * Profile page IDENTITY (03-APP-FLOW T1 → Profile) — the owner's name + email.
 *
 * Deliberately account-level and nothing more (docs/12 P5). Plans are per property,
 * so this hook no longer answers "is this owner Pro?" — there is no such answer once
 * an account can hold a Free and a Max property at once. The Profile screen renders
 * a per-property plan pill for EVERY property from the switcher context
 * (ActivePropertyProvider), which reads each property's own tier.
 *
 * Demo mode never touches Supabase (docs/05 §8).
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";

export interface ProfileData {
  demo: boolean;
  fullName: string | null;
  email: string | null;
}

export const profileKeys = {
  all: ["profile"] as const,
};

async function fetchProfile(): Promise<ProfileData> {
  if (isDemoMode()) {
    return { demo: true, fullName: null, email: null };
  }

  const supabase = getBrowserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = user?.email ?? null;
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const fullName = (meta.full_name || meta.name || "").trim() || null;

  return { demo: false, fullName, email };
}

export function useProfile() {
  return useQuery({ queryKey: profileKeys.all, queryFn: fetchProfile });
}
