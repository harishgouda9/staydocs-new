"use client";

import { useDemoMode } from "@/lib/demo-mode";

/** Amber demo banner shown on Today while in demo mode (03-APP-FLOW Flow E). */
export function DemoBanner() {
  const demo = useDemoMode();
  if (!demo) return null;
  return (
    <div className="rounded-pill border border-amber-border bg-amber-tint px-4 py-2.5 text-[13px] text-ink-2">
      You&apos;re exploring a demo. Nothing here is saved.
    </div>
  );
}
