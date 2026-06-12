"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  LogIn,
  LogOut,
  Settings,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { useAccount } from "@/lib/hooks/useAccount";
import { signOut } from "@/lib/supabase";
import { clearDemoMode } from "@/lib/demo-mode";
import { resetAnalytics } from "@/lib/analytics";

/**
 * Account sheet (03-APP-FLOW T1, Flow E) — opened from the top-bar profile circle.
 *
 * Signed in: name + email, links to Profile / Settings, and a destructive Log out
 * that ends the Supabase session, drops the cached data, and returns to /login
 * (the middleware then guards the protected tabs).
 *
 * Demo: a "changes won't be saved" header plus the two sales exits — Sign in and
 * Create free account — each of which clears demo state first (so the next screen
 * is a clean real-account flow, not demo). No Log out in demo (there's no session).
 */
export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useAccount();
  const demo = data?.demo ?? false;

  function navigate(path: string) {
    onClose();
    router.push(path);
  }

  async function handleLogout() {
    // End the session server-safe; clear the local copy of the user's data either
    // way so nothing leaks into the next person on this device.
    try {
      await signOut();
    } catch {
      // Already signed out / offline — fall through and clear locally anyway.
    }
    resetAnalytics();
    queryClient.clear();
    onClose();
    router.replace("/login");
  }

  function exitDemo(path: "/login" | "/signup") {
    clearDemoMode();
    resetAnalytics();
    queryClient.clear();
    onClose();
    router.replace(path);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Account">
      {demo ? (
        <div className="pb-2">
          <div className="rounded-card bg-amber-tint px-4 py-3.5">
            <p className="text-[15px] font-medium text-ink">Demo mode</p>
            <p className="mt-0.5 text-[13px] text-ink-2">Changes won&apos;t be saved.</p>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => exitDemo("/login")}
              className="flex h-input w-full items-center justify-center gap-2 rounded-pill bg-ink text-[15px] font-medium text-surface"
            >
              <LogIn size={18} strokeWidth={1.75} />
              Sign in
            </button>
            <button
              type="button"
              onClick={() => exitDemo("/signup")}
              className="flex h-input w-full items-center justify-center gap-2 rounded-pill bg-sage text-[15px] font-medium text-surface"
            >
              Create free account
            </button>
          </div>
        </div>
      ) : (
        <div className="pb-2">
          <div className="flex items-center gap-3 rounded-card bg-surface-muted px-4 py-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-surface">
              {data?.initials ?? <UserRound size={20} strokeWidth={1.75} />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium text-ink">
                {data?.fullName ?? "Your account"}
              </p>
              {data?.email && <p className="truncate text-[13px] text-ink-2">{data.email}</p>}
            </div>
          </div>

          <nav className="mt-4 divide-y divide-hairline overflow-hidden rounded-card border border-hairline">
            <AccountRow icon={UserRound} label="Profile" onClick={() => navigate("/settings/profile")} />
            <AccountRow icon={Settings} label="Settings" onClick={() => navigate("/settings")} />
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-pill border border-hairline px-4 py-3 text-[15px] font-medium text-brick hover:bg-brick-tint"
          >
            <LogOut size={18} strokeWidth={1.75} />
            Log out
          </button>
        </div>
      )}
    </Sheet>
  );
}

function AccountRow({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-muted"
    >
      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-ink-2" />
      <span className="flex-1 text-[15px] font-medium text-ink">{label}</span>
      <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
    </button>
  );
}
