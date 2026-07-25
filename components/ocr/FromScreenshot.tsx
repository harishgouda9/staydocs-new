"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ClipboardPaste, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { QuickAddForm } from "@/components/forms/QuickAddForm";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { useScanScreenshot } from "@/lib/hooks/useOcrScan";
import { isDemoMode } from "@/lib/demo-mode";
import { ocrToBookingPrefill, type OcrResult } from "@/lib/ocr";
import { cn } from "@/lib/utils";

type Stage = "capture" | "reading" | "review" | "capped" | "failed" | "manual";

/** Screenshot sources we can read (informational chips, O1a). Muted channel dots. */
const SOURCES: { label: string; dot: string }[] = [
  { label: "Airbnb", dot: "bg-ch-airbnb" },
  { label: "Booking.com", dot: "bg-ch-booking" },
  { label: "Agoda", dot: "bg-ch-agoda" },
  { label: "MakeMyTrip", dot: "bg-ch-mmt" },
  { label: "WhatsApp", dot: "bg-ch-direct" },
  { label: "Email", dot: "bg-ch-manual" },
];

/**
 * From screenshot (03-APP-FLOW Flow C, O1a/b/c). Three stages — capture, reading,
 * review — plus the cap upsell and the manual fallback. The image is compressed
 * and scanned by `/api/ocr/scan`; a usable read prefills the same conflict-checked
 * booking form (Phase 3). A failed read never dead-ends — it drops to manual entry.
 */
export function FromScreenshot() {
  const router = useRouter();
  const scan = useScanScreenshot();
  const fileRef = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<Stage>("capture");
  const [result, setResult] = useState<OcrResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failedMsg, setFailedMsg] = useState<string>("");

  // The scan is metered against the captured property (docs/12 P5). On a cold
  // load the property list may still be resolving for a beat — hold the scan
  // rather than fire with no id and surface a misleading "couldn't read" error.
  const capturedPropertyId = useCapturedPropertyId();
  const scanReady = isDemoMode() || capturedPropertyId !== null;

  const runScan = useCallback(
    async (file: Blob) => {
      if (!scanReady) {
        setNotice("One moment — still loading your rooms. Try again.");
        return;
      }
      setNotice(null);
      setPreview(URL.createObjectURL(file));
      setStage("reading");
      const res = await scan.mutateAsync(file);
      if (res.status === "ok") {
        setResult(res.result);
        setStage("review");
      } else if (res.status === "capped") {
        setStage("capped");
      } else if (res.status === "rate_limited") {
        setStage("capture");
        setNotice("One scan at a time — wait a moment and try again.");
      } else {
        setFailedMsg(res.friendly);
        setStage("failed");
      }
    },
    [scan, scanReady],
  );

  // Clipboard paste (O1a) — only while waiting to capture.
  useEffect(() => {
    if (stage !== "capture") return;
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      const file = item?.getAsFile();
      if (file) runScan(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [stage, runScan]);

  // Don't leak the preview object URL.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const prefill = result ? ocrToBookingPrefill(result) : null;
  const goToday = () => router.push("/today");

  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="sticky top-0 z-10 flex items-center gap-1 border-b border-hairline bg-canvas px-4 py-3">
        <Link
          href="/today"
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface-muted"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </Link>
        <h1 className="text-[17px] font-semibold text-ink">From screenshot</h1>
      </div>

      <div className="px-4 pb-nav pt-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) runScan(f);
            e.target.value = ""; // allow re-picking the same file
          }}
        />

        {stage === "capture" && (
          <CaptureStage notice={notice} onUpload={() => fileRef.current?.click()} />
        )}

        {stage === "reading" && <ReadingStage preview={preview} />}

        {stage === "review" && prefill && (
          <div className="space-y-4">
            {preview && <PreviewThumb src={preview} />}
            <p className="text-[13px] text-ink-2">
              Check the details below, then save. Fields with an amber dot are worth a second look.
            </p>
            <QuickAddForm
              onSaved={goToday}
              prefill={prefill.prefill}
              lowConfidence={prefill.lowConfidence}
              roomHint={prefill.roomHint}
              allSources
              expandDetails
              submitLabel="Save booking"
            />
            <DiscardLink onClick={() => router.push("/bookings")} />
          </div>
        )}

        {stage === "capped" && (
          <CappedStage
            onSeePlans={() => router.push("/paywall")}
            onManual={() => setStage("manual")}
            onBack={goToday}
          />
        )}

        {stage === "failed" && (
          <div className="space-y-4">
            <FailedBanner message={failedMsg} />
            <QuickAddForm onSaved={goToday} submitLabel="Save booking" />
          </div>
        )}

        {stage === "manual" && (
          <div className="space-y-4">
            <p className="text-[14px] text-ink-2">Add the booking manually.</p>
            <QuickAddForm onSaved={goToday} submitLabel="Save booking" />
          </div>
        )}
      </div>
    </div>
  );
}

function CaptureStage({ notice, onUpload }: { notice: string | null; onUpload: () => void }) {
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-ink-2">
        Upload or paste a booking screenshot. We will read the guest, dates and amount for you.
      </p>

      <button
        type="button"
        onClick={onUpload}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-3 rounded-card border border-dashed border-hairline",
          "bg-surface px-4 py-10 text-center transition-colors hover:border-amber-border hover:bg-amber-tint/30",
        )}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-ink-2">
          <Upload size={22} strokeWidth={1.75} />
        </span>
        <span className="text-[15px] font-medium text-ink">Upload a screenshot</span>
        <span className="flex items-center gap-1.5 text-[13px] text-ink-3">
          <ClipboardPaste size={15} strokeWidth={1.75} />
          or paste from your clipboard
        </span>
      </button>

      {notice && (
        <p className="rounded-card bg-amber-tint px-4 py-3 text-[13px] font-medium text-amber">{notice}</p>
      )}

      <div>
        <p className="mb-2 text-[12px] font-medium uppercase tracking-widest text-ink-3">
          Works with screenshots from
        </p>
        <div className="flex flex-wrap gap-2">
          {SOURCES.map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-1.5 rounded-pill border border-hairline bg-surface px-3 py-1 text-[13px] text-ink-2"
            >
              <span className={cn("h-2 w-2 rounded-full", s.dot)} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReadingStage({ preview }: { preview: string | null }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {preview && <PreviewThumb src={preview} />}
      <p className="flex items-center gap-2 text-[14px] font-medium text-ink-2">
        <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-amber" />
        Reading… about 10 seconds
      </p>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-input animate-pulse rounded-pill bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}

function PreviewThumb({ src }: { src: string }) {
  return (
    // A transient object URL, not a remote asset — next/image would not help here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="Screenshot preview"
      className="max-h-44 w-full rounded-card border border-hairline object-contain"
    />
  );
}

function CappedStage({
  onSeePlans,
  onManual,
  onBack,
}: {
  onSeePlans: () => void;
  onManual: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-5 pt-2">
      <div className="rounded-card border border-amber-border bg-amber-tint px-4 py-4">
        <p className="text-[15px] font-medium text-ink">You have used your 10 free scans this month</p>
        <p className="mt-1 text-[13px] text-ink-2">
          Reading screenshots automatically comes with Pro. You can still add this booking by hand —
          it takes about half a minute.
        </p>
      </div>
      <Button fullWidth onClick={onSeePlans}>
        See Pro plans
      </Button>
      <Button variant="secondary" fullWidth onClick={onManual}>
        Enter the booking manually
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="block w-full text-center text-[14px] text-ink-2 underline underline-offset-2"
      >
        Not now
      </button>
    </div>
  );
}

function FailedBanner({ message }: { message: string }) {
  return (
    <div className="rounded-card border border-hairline bg-surface-muted px-4 py-3">
      <p className="text-[14px] font-medium text-ink">{message || "Couldn't read that one"}</p>
      <p className="mt-1 text-[13px] text-ink-2">Add it manually below — it only takes a moment.</p>
    </div>
  );
}

function DiscardLink({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full text-center text-[14px] text-ink-2 underline underline-offset-2"
    >
      Discard
    </button>
  );
}
