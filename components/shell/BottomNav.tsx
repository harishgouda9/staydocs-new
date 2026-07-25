"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ClipboardList, Home, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { AddBookingSheet } from "@/components/sheets/AddBookingSheet";
import { useFabVisibility } from "@/components/shell/FabVisibility";

/**
 * Bottom nav + center FAB (03-APP-FLOW §1, 04-UIUX-BRIEF). Height 88 (h-nav,
 * never h-20). Active tab is amber (primary brand); the FAB is ink fill, never
 * amber. The FAB opens the add-booking sheet.
 */
const TABS = [
  { href: "/today", label: "Today", Icon: Home },
  { href: "/calendar", label: "Calendar", Icon: CalendarDays },
  { href: "/bookings", label: "Bookings", Icon: ClipboardList },
  { href: "/settings", label: "Settings", Icon: Settings },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const { hidden } = useFabVisibility();

  // Detail / sub-screens push over the tabs and show no bottom nav
  // (03-APP-FLOW §1; B2 booking detail + its edit screen, CH channels). The list
  // `/bookings` and `/settings` keep the nav — only a deeper sub-screen hides it.
  if (/^\/(bookings\/[^/]+|properties\/new|settings\/channels|settings\/whatsapp|settings\/feedback|settings\/profile|settings\/terms|settings\/privacy)/.test(pathname)) return null;

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto h-nav w-full max-w-[440px] border-t border-hairline bg-surface">
        <div className="grid h-full grid-cols-5 items-start pt-2.5">
          <TabLink {...TABS[0]} active={isActive(pathname, TABS[0].href)} />
          <TabLink {...TABS[1]} active={isActive(pathname, TABS[1].href)} />

          {/* Center FAB — ink fill, raised above the bar. Hidden while a screen
              owns the bottom (e.g. the calendar ActionPanel). */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              aria-label="Add booking"
              aria-hidden={hidden}
              tabIndex={hidden ? -1 : 0}
              className={cn(
                "-mt-5 flex h-14 w-14 items-center justify-center rounded-pill bg-ink text-surface shadow-[0_6px_20px_rgba(31,29,27,0.28)] transition-all active:scale-95",
                hidden && "pointer-events-none scale-90 opacity-0",
              )}
            >
              <Plus size={26} strokeWidth={1.75} />
            </button>
          </div>

          <TabLink {...TABS[2]} active={isActive(pathname, TABS[2].href)} />
          <TabLink {...TABS[3]} active={isActive(pathname, TABS[3].href)} />
        </div>
      </nav>

      <AddBookingSheet open={addOpen} onClose={() => setAddOpen(false)} />
    </>
  );
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function TabLink({
  href,
  label,
  Icon,
  active,
}: {
  href: string;
  label: string;
  Icon: typeof Home;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center gap-1 text-[11px] font-medium transition-colors",
        active ? "text-amber" : "text-ink-3 hover:text-ink-2",
      )}
    >
      <Icon size={22} strokeWidth={1.75} />
      {label}
    </Link>
  );
}
