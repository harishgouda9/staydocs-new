"use client";

import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAccount } from "@/lib/hooks/useAccount";
import { useAccountActions } from "@/lib/hooks/useAccountActions";

/**
 * The account summary at the top of Settings (S1). Signed in: a tappable card to
 * Profile showing name/email + initials. Demo: a "not saved" notice with the
 * sales exit. Centralises the one place an owner reaches their account + sign-out
 * from the Settings tab (previously only reachable via the top-bar circle).
 */
export function SettingsAccountCard() {
  const { data, isLoading } = useAccount();
  const { exitDemo } = useAccountActions();

  if (isLoading || !data) {
    return <div className="h-[76px] animate-pulse rounded-card bg-surface-muted" aria-busy="true" />;
  }

  if (data.demo) {
    return (
      <div className="rounded-card border border-amber-border bg-amber-tint px-4 py-4">
        <p className="text-[15px] font-medium text-ink">You&apos;re in demo mode</p>
        <p className="mt-0.5 text-[13px] text-ink-2">Create a free account to save your bookings and settings.</p>
        <Button variant="ink" className="mt-3" onClick={() => exitDemo("/signup")}>
          Create free account
        </Button>
      </div>
    );
  }

  return (
    <Link
      href="/settings/profile"
      className="flex items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3.5 hover:bg-surface-muted"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-surface">
        {data.initials ?? <UserRound size={20} strokeWidth={1.75} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-ink">{data.fullName ?? "Your account"}</span>
        <span className="block truncate text-[13px] text-ink-2">{data.email ?? "View and edit your profile"}</span>
      </span>
      <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
    </Link>
  );
}
