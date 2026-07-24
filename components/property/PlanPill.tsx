"use client";

/**
 * A property's plan, at a glance (docs/12 P2). Free is quiet (grey), Pro is the
 * amber tint, Max is solid amber — amber is the primary brand, so "more plan"
 * reads as "more brand". House tokens only; no new colors.
 */
import { cn } from "@/lib/utils";
import type { PlanTier } from "@/lib/database.types";

const PLAN_PILL: Record<PlanTier, { label: string; className: string }> = {
  free: { label: "Free", className: "bg-surface-muted text-ink-2" },
  pro: { label: "Pro", className: "bg-amber-tint text-amber" },
  max: { label: "Max", className: "bg-amber text-surface" },
};

export function PlanPill({ tier, className }: { tier: PlanTier; className?: string }) {
  const meta = PLAN_PILL[tier];
  return (
    <span
      className={cn(
        "shrink-0 rounded-pill px-2 py-0.5 text-[11px] font-medium",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
