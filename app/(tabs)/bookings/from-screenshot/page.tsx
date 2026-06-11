"use client";

import dynamic from "next/dynamic";

/**
 * OCR review route (Flow C). The heavy screen — client-side image compression +
 * the review form — is code-split and loaded on demand with a skeleton, so it
 * never weighs on the hot Today path (02-TRD §6 lazy-load).
 */
const FromScreenshot = dynamic(
  () => import("@/components/ocr/FromScreenshot").then((m) => m.FromScreenshot),
  { ssr: false, loading: () => <OcrSkeleton /> },
);

export default function FromScreenshotPage() {
  return <FromScreenshot />;
}

function OcrSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[440px] space-y-4 px-6 py-7" aria-busy="true">
      <div className="h-6 w-40 animate-pulse rounded-pill bg-surface-muted" />
      <div className="h-[180px] animate-pulse rounded-card bg-surface-muted" />
      <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
      <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
    </div>
  );
}
