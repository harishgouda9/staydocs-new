import Link from "next/link";
import {
  BedDouble,
  CalendarSync,
  ChevronRight,
  Crown,
  FileText,
  LifeBuoy,
  MessageCircle,
  ShieldCheck,
  Star,
  type LucideIcon,
} from "lucide-react";
import { SettingsAccountCard } from "@/components/settings/SettingsAccountCard";
import { SettingsSignOut } from "@/components/settings/SettingsSignOut";
import { APP_VERSION, SUPPORT_EMAIL } from "@/lib/version";

// Settings (S1). Top: the account card (→ Profile / sign-out). Then the live
// integrations (Pro, calendar sync, WhatsApp), a support & legal group, the app
// version, and sign-out at the foot.
export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-5 px-6 py-8 pb-nav">
      <h1 className="text-[22px] font-semibold text-ink">Settings</h1>

      <SettingsAccountCard />

      <Group label="Your plan & tools">
        <Row
          href="/paywall"
          icon={Crown}
          tone="amber"
          title="StayDocs Pro"
          hint="Unlimited rooms, bookings, and more"
        />
        <Row
          href="/settings/rooms"
          icon={BedDouble}
          tone="sage"
          title="Rooms"
          hint="Add a room or change its usual price"
        />
        <Row
          href="/settings/channels"
          icon={CalendarSync}
          tone="sage"
          title="Keep my online calendars in sync"
          hint="Airbnb, Booking.com, Agoda, MakeMyTrip"
        />
        <Row
          href="/settings/whatsapp"
          icon={MessageCircle}
          tone="sage"
          title="WhatsApp daily summary"
          hint="A morning message to your team"
        />
        <Row
          href="/settings/feedback"
          icon={Star}
          tone="sage"
          title="Guest feedback requests"
          hint="Ask happy guests to leave a review"
        />
      </Group>

      <Group label="Support & legal">
        <Row
          href={`mailto:${SUPPORT_EMAIL}`}
          icon={LifeBuoy}
          tone="muted"
          title="Help & support"
          hint="Get in touch with us"
          external
        />
        <Row href="/settings/terms" icon={FileText} tone="muted" title="Terms of service" />
        <Row href="/settings/privacy" icon={ShieldCheck} tone="muted" title="Privacy policy" />
      </Group>

      <p className="px-1 text-center text-[12px] text-ink-3">StayDocs · version {APP_VERSION}</p>

      <SettingsSignOut />
    </main>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-[12px] font-medium uppercase tracking-widest text-ink-3">{label}</h2>
      <nav className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        {children}
      </nav>
    </section>
  );
}

const TONE: Record<"amber" | "sage" | "muted", string> = {
  amber: "bg-amber-tint text-amber",
  sage: "bg-sage-bg text-sage",
  muted: "bg-surface-muted text-ink-2",
};

function Row({
  href,
  icon: Icon,
  tone,
  title,
  hint,
  external,
}: {
  href: string;
  icon: LucideIcon;
  tone: "amber" | "sage" | "muted";
  title: string;
  hint?: string;
  external?: boolean;
}) {
  const body = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-pill ${TONE[tone]}`}>
        <Icon size={18} strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-ink">{title}</span>
        {hint && <span className="block text-[13px] text-ink-2">{hint}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
    </>
  );
  const className = "flex items-center gap-3 px-4 py-4 hover:bg-surface-muted";

  if (external) {
    return (
      <a href={href} className={className}>
        {body}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  );
}
