"use client";

import { LogOut } from "lucide-react";
import { useAccount } from "@/lib/hooks/useAccount";
import { useAccountActions } from "@/lib/hooks/useAccountActions";

/**
 * Sign-out control at the foot of Settings (S1). Real session → end it and return
 * to /login. Demo has no session, so it offers the exit to a real sign-in instead
 * (clearing demo state first). Hidden while the account is still loading.
 */
export function SettingsSignOut() {
  const { data } = useAccount();
  const { logout, exitDemo } = useAccountActions();
  if (!data) return null;

  if (data.demo) {
    return (
      <button
        type="button"
        onClick={() => exitDemo("/login")}
        className="flex w-full items-center justify-center gap-2 rounded-pill border border-hairline px-4 py-3 text-[15px] font-medium text-ink-2 hover:bg-surface-muted"
      >
        <LogOut size={18} strokeWidth={1.75} />
        Leave demo
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void logout()}
      className="flex w-full items-center justify-center gap-2 rounded-pill border border-hairline px-4 py-3 text-[15px] font-medium text-brick hover:bg-brick-tint"
    >
      <LogOut size={18} strokeWidth={1.75} />
      Sign out
    </button>
  );
}
