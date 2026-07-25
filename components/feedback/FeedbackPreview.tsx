"use client";

import { MessageCircle } from "lucide-react";
import { renderFeedbackMessage, feedbackVariables } from "@/lib/feedback";

/**
 * Live preview of the feedback request (docs/12 P5 Part C). Renders the EXACT
 * message the guest sees on WhatsApp — `renderFeedbackMessage` of the same three
 * variables the cron sends — so the preview can't drift from what's delivered.
 */
export function FeedbackPreview({
  propertyName,
  guestName,
  reviewUrl,
}: {
  propertyName: string;
  guestName: string;
  reviewUrl: string | null;
}) {
  const link = reviewUrl?.trim() || "your review link";
  const message = renderFeedbackMessage(feedbackVariables(propertyName, guestName, link));

  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
        <MessageCircle size={15} strokeWidth={1.75} className="text-sage" />
        Preview
      </div>
      <div className="rounded-[14px] bg-sage-bg px-4 py-3">
        <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
          {message}
        </p>
      </div>
      <p className="mt-2.5 text-[12px] text-ink-3">
        {reviewUrl?.trim()
          ? "This is exactly what your guest receives on checkout day."
          : "Add your review link below and it will appear here."}
      </p>
    </div>
  );
}
