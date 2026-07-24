"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Home, LogOut, Mail, RefreshCw, type LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { PlanPill } from "@/components/property/PlanPill";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { useProfile, profileKeys, type ProfileData } from "@/lib/hooks/useProfile";
import { accountKeys } from "@/lib/hooks/useAccount";
import { useAccountActions } from "@/lib/hooks/useAccountActions";
import { updateFullName } from "@/lib/supabase";
import { initialsFrom } from "@/lib/account";

/**
 * Profile (03-APP-FLOW T1 → Profile), opened from the top-bar Account sheet. A
 * sub-screen: it pushes over the tabs (the nav hides for /settings/profile).
 *
 * Signed in: edit your name (the one real edit — it writes to the auth profile),
 * see your email / property / plan, and sign out. Demo has no account to edit, so
 * it shows the sales exit instead (create a free account / sign in).
 */
export function ProfileScreen() {
  const { data, isLoading, isError, refetch } = useProfile();

  return (
    <main className="flex flex-col gap-6 px-6 py-7">
      <header className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[22px] font-semibold text-ink">Profile</h1>
      </header>

      {isLoading && <ProfileSkeleton />}
      {isError && <RetryCard onRetry={() => refetch()} />}
      {data?.demo && <DemoNotice />}
      {data && !data.demo && <SignedInProfile data={data} />}
    </main>
  );
}

function SignedInProfile({ data }: { data: ProfileData }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { logout } = useAccountActions();
  const { activeProperty } = useActiveProperty();
  const [name, setName] = useState(data.fullName ?? "");
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const dirty = trimmed !== (data.fullName ?? "");
  const valid = trimmed.length > 0;

  async function onSave() {
    if (!dirty || !valid || saving) return;
    setSaving(true);
    try {
      await updateFullName(trimmed);
      // Refresh the Profile page AND the top bar / Account sheet identity.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: profileKeys.all }),
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
      ]);
      toast("Profile saved", "success");
    } catch {
      toast("Couldn't save — try again", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="flex flex-col items-center pt-2">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-ink text-[32px] font-semibold text-surface">
          {initialsFrom(data.fullName, data.email)}
        </span>
        <p className="mt-4 text-[20px] font-semibold text-ink">{data.fullName ?? "Your account"}</p>
        <p className="mt-1 text-[13px] text-ink-2">
          {activeProperty ? `Owner · ${activeProperty.name}` : "Owner"}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-ink-2">Your name</h2>
        <Input
          label="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your full name"
          error={dirty && !valid ? "Enter your name." : undefined}
          maxLength={80}
          autoComplete="name"
        />
        <Button variant="ink" onClick={onSave} disabled={!dirty || !valid} loading={saving} fullWidth>
          Save changes
        </Button>
      </section>

      <section className="space-y-2">
        <h2 className="text-[13px] font-medium text-ink-2">Account</h2>
        <div className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
          <InfoRow icon={Mail} label="Email" value={data.email ?? "—"} />
        </div>
      </section>

      <PropertiesSection />

      <button
        type="button"
        onClick={logout}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-pill border border-hairline px-4 py-3 text-[15px] font-medium text-brick hover:bg-brick-tint"
      >
        <LogOut size={18} strokeWidth={1.75} />
        Sign out
      </button>
    </>
  );
}

/**
 * Every property the owner holds, each with its OWN plan and a link to manage that
 * plan (docs/12 P2 — plans are per property). "Manage plan" switches to the
 * property first, so the paywall opens for the one you tapped.
 */
function PropertiesSection() {
  const router = useRouter();
  const { properties, activePropertyId, switchTo } = useActiveProperty();
  if (properties.length === 0) return null;

  function managePlan(propertyId: string) {
    switchTo(propertyId);
    router.push("/paywall");
  }

  return (
    <section className="space-y-2">
      <h2 className="text-[13px] font-medium text-ink-2">Your properties</h2>
      <div className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        {properties.map((property) => (
          <div key={property.id} className="flex items-center gap-3 px-4 py-3.5">
            <Home size={18} strokeWidth={1.75} className="shrink-0 text-ink-2" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[15px] font-medium text-ink">{property.name}</span>
                <PlanPill tier={property.tier} />
                {property.id === activePropertyId && (
                  <span className="shrink-0 text-[11px] text-sage">Active</span>
                )}
              </div>
              {property.location && (
                <p className="mt-0.5 truncate text-[13px] text-ink-2">{property.location}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => managePlan(property.id)}
              className="shrink-0 text-[13px] font-medium text-ink-2 hover:text-ink"
            >
              Manage plan
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-ink-2" />
      <span className="flex-1 text-[13px] text-ink-2">{label}</span>
      <span className="max-w-[58%] truncate text-[14px] font-medium text-ink">{value}</span>
    </div>
  );
}

function DemoNotice() {
  const { exitDemo } = useAccountActions();
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-card border border-amber-border bg-amber-tint px-4 py-4">
        <p className="text-[15px] font-medium text-ink">You&apos;re in demo mode</p>
        <p className="mt-1 text-[13px] text-ink-2">
          Create a free account to set up your profile and save your bookings.
        </p>
      </div>
      <Button variant="ink" onClick={() => exitDemo("/signup")} fullWidth>
        Create free account
      </Button>
      <button
        type="button"
        onClick={() => exitDemo("/login")}
        className="text-center text-[14px] font-medium text-ink-2 hover:text-ink"
      >
        I already have an account
      </button>
    </div>
  );
}

function RetryCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-5 text-center">
      <p className="text-[14px] text-ink-2">We couldn&apos;t load your profile.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
      >
        <RefreshCw size={15} strokeWidth={1.75} />
        Try again
      </button>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex flex-col items-center gap-3 pt-2">
        <div className="h-24 w-24 animate-pulse rounded-full bg-surface-muted" />
        <div className="h-4 w-40 animate-pulse rounded-pill bg-surface-muted" />
        <div className="h-3 w-28 animate-pulse rounded-pill bg-surface-muted" />
      </div>
      <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
      <div className="h-[150px] animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}
