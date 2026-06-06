"use client";

import { useState } from "react";
import { Check, Copy, Link2, RefreshCw } from "lucide-react";
import { OTA_META, EXPORT_LATENCY_NOTE, type OtaType } from "@/lib/ical/channels";
import { cn } from "@/lib/utils";

/**
 * A copyable PUBLIC export link with paste-into-the-OTA steps (03-APP-FLOW Flow F
 * Part 2). Used for a room's generic link and for a channel's echo-safe link.
 * Owner-facing copy calls it "your calendar link," never "iCal URL."
 */
export function ExportLinkCard({
  url,
  otaType,
  onRotate,
  rotating,
}: {
  url: string;
  /** When set, shows that OTA's specific paste steps; otherwise generic steps. */
  otaType?: OtaType;
  onRotate?: () => void;
  rotating?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  const steps = otaType
    ? OTA_META[otaType].exportSteps
    : [
        "Open your listing's calendar settings on the booking site.",
        "Find “import calendar” or “connect another calendar”.",
        "Paste this link and save it as “StayDocs”.",
      ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <div className="flex items-center gap-2 text-ink-2">
        <Link2 size={16} strokeWidth={1.75} />
        <span className="text-[13px] font-medium">Your calendar link</span>
      </div>

      <p className="mt-2 truncate rounded-pill bg-surface-muted px-3 py-2 text-[12px] text-ink-2" title={url}>
        {url}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-pill px-3 py-2 text-[13px] font-medium transition-colors",
            copied ? "bg-sage-bg text-sage" : "bg-ink text-surface hover:bg-ink/90",
          )}
        >
          {copied ? <Check size={15} strokeWidth={1.75} /> : <Copy size={15} strokeWidth={1.75} />}
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={() => setShowSteps((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
        >
          {showSteps ? "Hide steps" : "How to paste it"}
        </button>
        {onRotate && (
          <button
            type="button"
            onClick={onRotate}
            disabled={rotating}
            className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw size={15} strokeWidth={1.75} className={rotating ? "animate-spin" : undefined} />
            Refresh link
          </button>
        )}
      </div>

      {showSteps && (
        <ol className="mt-3 space-y-1.5 border-t border-hairline pt-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-2 text-[13px] text-ink-2">
              <span className="font-medium text-ink">{i + 1}.</span>
              {step}
            </li>
          ))}
        </ol>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-ink-3">{EXPORT_LATENCY_NOTE}</p>
    </div>
  );
}
