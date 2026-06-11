import type { Metadata } from "next";
import { CloudOff } from "lucide-react";

export const metadata: Metadata = {
  title: "Offline — StayDocs",
};

/**
 * Offline fallback (02-TRD §6B). Served by the service worker when a page can't
 * be reached from network or cache. Carries the honest guarantee boundary: the
 * instant double-booking check runs online; offline bookings are provisional and
 * sync on reconnect. Static + precached, so it renders with no network. Sentence
 * case, no exclamation, named tokens only (04-UIUX-BRIEF).
 */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col items-center justify-center gap-5 px-8 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-muted">
        <CloudOff size={28} strokeWidth={1.75} className="text-ink-2" aria-hidden />
      </span>

      <div className="space-y-2">
        <h1 className="text-[20px] font-semibold text-ink">You&apos;re offline</h1>
        <p className="text-[14px] leading-relaxed text-ink-2">
          You can keep adding and editing bookings — they save on this device and sync the moment
          you&apos;re back online.
        </p>
        <p className="text-[13px] leading-relaxed text-ink-3">
          The instant double-booking check runs online. Offline bookings are provisional until they
          sync.
        </p>
      </div>

      <a
        href="/today"
        className="inline-flex h-[48px] items-center justify-center rounded-pill bg-ink px-6 text-[15px] font-medium text-surface"
      >
        Try again
      </a>
    </main>
  );
}
