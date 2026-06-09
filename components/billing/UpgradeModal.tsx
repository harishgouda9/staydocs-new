"use client";

import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * UpgradeModal (F9) — a hand-built centered modal (Tailwind only, no UI libs).
 * Shown when a free-plan action hits a cap (e.g. the booking limit in Quick Add).
 * Primary CTA routes to the paywall; secondary dismisses. Sentence case, no emoji.
 */
export function UpgradeModal({
  open,
  onClose,
  title = "Upgrade to Pro",
  message,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  message: string;
}) {
  const router = useRouter();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center px-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative w-full max-w-[360px] rounded-card bg-surface p-6 text-center shadow-lg">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-tint text-amber">
          <Lock size={20} strokeWidth={1.75} />
        </span>
        <p className="mt-4 text-[17px] font-semibold text-ink">{title}</p>
        <p className="mt-1.5 text-[14px] text-ink-2">{message}</p>
        <div className="mt-5 space-y-2.5">
          <Button fullWidth onClick={() => router.push("/paywall")}>
            See Pro plans
          </Button>
          <Button variant="ghost" fullWidth onClick={onClose}>
            Not now
          </Button>
        </div>
      </div>
    </div>
  );
}
