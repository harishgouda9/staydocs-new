"use client";

import { useState } from "react";
import { UserRound } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { SyncPill } from "@/components/shell/SyncPill";
import { AccountSheet } from "@/components/shell/AccountSheet";
import { useAccount } from "@/lib/hooks/useAccount";
import { formatDateIN, todayIST } from "@/lib/utils";

/**
 * Today top bar (T1, 04-UIUX-BRIEF §5):
 *   left   — profile circle (ink, initials; a user icon in demo) → Account sheet
 *   center — property name + today's date
 *   right  — manual sync, then the notification bell (sync left of bell)
 */
export function TopBar() {
  const [accountOpen, setAccountOpen] = useState(false);
  const { data, isLoading } = useAccount();
  const today = todayIST();

  const showInitials = !!data && !data.demo && !!data.initials;

  return (
    <header className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => setAccountOpen(true)}
        aria-label="Account"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-[14px] font-semibold text-surface"
      >
        {showInitials ? data.initials : <UserRound size={18} strokeWidth={1.75} />}
      </button>

      <div className="min-w-0 flex-1">
        {isLoading ? (
          <div className="space-y-1.5 py-0.5" aria-busy="true">
            <div className="h-3.5 w-36 animate-pulse rounded-pill bg-surface-muted" />
            <div className="h-3 w-20 animate-pulse rounded-pill bg-surface-muted" />
          </div>
        ) : (
          <>
            <h1 className="truncate text-[16px] font-semibold leading-tight text-ink">
              {data?.propertyName ?? "Your property"}
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-ink-2">{formatDateIN(today, true)}</p>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <SyncPill />
        <NotificationBell />
      </div>

      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
    </header>
  );
}
