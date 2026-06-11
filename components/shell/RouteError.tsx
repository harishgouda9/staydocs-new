"use client";

/**
 * Reusable route error fallback (02-TRD §7). Rendered by the segment `error.tsx`
 * boundaries so a thrown render/data error shows a calm screen with a retry —
 * never a white page or a raw stack. Reports the error to Sentry (PII-scrubbed)
 * once, and maps it to friendly copy via friendlyMessage. Named tokens only.
 */
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { RefreshCw } from "lucide-react";
import { friendlyMessage } from "@/lib/errors";

export function RouteError({
  error,
  reset,
  title = "This screen didn't load",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-[440px] flex-col items-center justify-center gap-4 px-8 text-center">
      <div className="space-y-1.5">
        <h1 className="text-[18px] font-semibold text-ink">{title}</h1>
        <p className="text-[14px] leading-relaxed text-ink-2">{friendlyMessage(error)}</p>
      </div>
      <button
        type="button"
        onClick={reset}
        className="inline-flex h-[48px] items-center gap-1.5 rounded-pill bg-ink px-5 text-[15px] font-medium text-surface"
      >
        <RefreshCw size={16} strokeWidth={1.75} />
        Try again
      </button>
    </main>
  );
}
