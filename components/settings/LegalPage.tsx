import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Shared layout for the static legal screens (Terms, Privacy) reached from
 * Settings. A sub-screen: it pushes over the tabs (the bottom nav hides for
 * /settings/terms and /settings/privacy — see BottomNav).
 */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-5 px-6 py-7">
      <header className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[22px] font-semibold text-ink">{title}</h1>
      </header>
      <p className="text-[12px] text-ink-3">Last updated {updated}</p>
      <div className="flex flex-col gap-4 pb-nav text-[14px] leading-relaxed text-ink-2">{children}</div>
    </main>
  );
}

/** A titled paragraph block in a legal screen. */
export function LegalSection({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h2 className="text-[15px] font-medium text-ink">{heading}</h2>
      <p>{children}</p>
    </section>
  );
}
