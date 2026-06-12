"use client";

/**
 * Account identity for the Today top bar (T1) + the Account sheet — the owner's
 * name/email/initials and their property name. Real data (RLS-scoped) when signed
 * in; demo mode never touches Supabase (docs/05 §8) so it returns the demo
 * property name and a null identity (the profile circle shows a user icon, not
 * initials, and the sheet shows the "demo mode" branch).
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { WA_DEMO_PROPERTY } from "@/lib/whatsapp";
import { initialsFrom } from "@/lib/account";

export interface AccountData {
  demo: boolean;
  fullName: string | null;
  email: string | null;
  /** Two-letter profile initials, or null in demo (→ show the user icon). */
  initials: string | null;
  propertyName: string;
}

export const accountKeys = {
  all: ["account"] as const,
};

async function fetchAccount(): Promise<AccountData> {
  if (isDemoMode()) {
    return {
      demo: true,
      fullName: null,
      email: null,
      initials: null,
      propertyName: WA_DEMO_PROPERTY,
    };
  }

  const supabase = getBrowserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = user?.email ?? null;
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const fullName = (meta.full_name || meta.name || "").trim() || null;

  // The owner's first property names the top bar. RLS scopes this to the user.
  const { data: property } = await supabase
    .from("properties")
    .select("name")
    .order("created_at")
    .limit(1)
    .maybeSingle();

  return {
    demo: false,
    fullName,
    email,
    initials: initialsFrom(fullName, email),
    propertyName: property?.name ?? "Your property",
  };
}

export function useAccount() {
  return useQuery({
    queryKey: accountKeys.all,
    queryFn: fetchAccount,
    staleTime: 5 * 60_000,
  });
}
