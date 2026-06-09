import Link from "next/link";
import { CalendarSync, ChevronRight, Crown, MessageCircle } from "lucide-react";

// Settings (S1) — placeholder shell. Real account/support sections land later;
// the calendar-sync row (CH, Flow F) and WhatsApp summary row (WA, Flow D) are live.
export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-4 px-6 py-8">
      <h1 className="text-[22px] font-semibold text-ink">Settings</h1>
      <p className="text-[14px] text-ink-2">Account, integrations, and support will live here.</p>

      <nav className="mt-2 divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        <Link
          href="/paywall"
          className="flex items-center gap-3 px-4 py-4 hover:bg-surface-muted"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-pill bg-amber-tint text-amber">
            <Crown size={18} strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-ink">StayDocs Pro</span>
            <span className="block text-[13px] text-ink-2">Unlimited rooms, bookings, and more</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        </Link>

        <Link
          href="/settings/channels"
          className="flex items-center gap-3 px-4 py-4 hover:bg-surface-muted"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-pill bg-sage-bg text-sage">
            <CalendarSync size={18} strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-ink">Keep my online calendars in sync</span>
            <span className="block text-[13px] text-ink-2">Airbnb, Booking.com, Agoda, MakeMyTrip</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        </Link>

        <Link
          href="/settings/whatsapp"
          className="flex items-center gap-3 px-4 py-4 hover:bg-surface-muted"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-pill bg-sage-bg text-sage">
            <MessageCircle size={18} strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-ink">WhatsApp daily summary</span>
            <span className="block text-[13px] text-ink-2">A morning message to your team</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        </Link>
      </nav>
    </main>
  );
}
