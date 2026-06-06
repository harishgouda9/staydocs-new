import type { OtaType } from "@/lib/ical/channels";
import { cn } from "@/lib/utils";

/**
 * Muted OTA source dot (04-UIUX-BRIEF — channel colors are dots/stripes only,
 * never fills/accents). Class names are spelled out so Tailwind's JIT keeps them.
 */
const DOT_BG: Record<OtaType, string> = {
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

export function SourceDot({ type, className }: { type: OtaType; className?: string }) {
  return <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT_BG[type], className)} />;
}
