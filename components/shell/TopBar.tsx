"use client";

import { useState } from "react";
import { ChevronDown, UserRound } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { SyncPill } from "@/components/shell/SyncPill";
import { AccountSheet } from "@/components/shell/AccountSheet";
import { PlanPill } from "@/components/property/PlanPill";
import { PropertySwitcherSheet } from "@/components/property/PropertySwitcherSheet";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { useAccount } from "@/lib/hooks/useAccount";
import { formatDateIN, todayIST } from "@/lib/utils";

/**
 * Today top bar (T1, 04-UIUX-BRIEF §5; switcher per docs/12 P2):
 *   left   — profile circle (ink, initials; a user icon in demo) → Account sheet
 *   middle — ACTIVE property name + chevron + its plan pill → property switcher,
 *            with today's date beneath
 *   right  — manual sync, then the notification bell (sync left of bell)
 *
 * The chevron shows even with a single property so owners discover that they can
 * hold more than one (docs/12 P2). Bar height is unchanged.
 */
export function TopBar() {
  const [accountOpen, setAccountOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const { data } = useAccount();
  const { activeProperty, isLoading } = useActiveProperty();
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
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            aria-label="Switch property"
            aria-haspopup="dialog"
            className="block w-full min-w-0 text-left"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <h1 className="truncate text-[16px] font-semibold leading-tight text-ink">
                {activeProperty?.name ?? "Your property"}
              </h1>
              <ChevronDown size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              {activeProperty && <PlanPill tier={activeProperty.tier} />}
            </span>
            <span className="mt-0.5 block truncate text-[13px] text-ink-2">
              {formatDateIN(today, true)}
            </span>
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <SyncPill />
        <NotificationBell />
      </div>

      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
      <PropertySwitcherSheet open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </header>
  );
}
