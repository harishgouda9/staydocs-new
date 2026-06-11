"use client";

import { usePathname } from "next/navigation";
import { useDemoMode } from "@/lib/hooks/useDemoMode";

/** The four top-level tab roots (03-APP-FLOW §1). Sub-routes don't show the banner. */
const TAB_ROOTS = new Set(["/today", "/calendar", "/bookings", "/settings"]);

/**
 * Demo banner (03-APP-FLOW Flow E). Shown in demo mode on the four tab roots ONLY
 * — not on sub-routes (booking detail, channels, whatsapp, from-screenshot, room
 * calendar) where it would crowd a focused task. Rendered once in the tabs layout.
 */
export function DemoBanner() {
  const demo = useDemoMode();
  const pathname = usePathname();
  if (!demo || !TAB_ROOTS.has(pathname)) return null;
  return (
    <div className="mx-6 mb-1 mt-5 rounded-pill border border-amber-border bg-amber-tint px-4 py-2.5 text-[13px] text-ink-2">
      You&apos;re exploring a demo. Nothing here is saved.
    </div>
  );
}
