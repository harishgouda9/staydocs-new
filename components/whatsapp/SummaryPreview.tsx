"use client";

import { MessageCircle } from "lucide-react";
import { renderFullMessage, summaryVariables, type SummaryBooking } from "@/lib/whatsapp";

/**
 * Live preview of the daily summary (WA, 03-APP-FLOW Flow D). Renders the EXACT
 * message a recipient sees on WhatsApp — `renderFullMessage` of the same three
 * variables the cron sends — so the preview can't drift from what's delivered.
 */
export function SummaryPreview({
  propertyName,
  today,
  bookings,
}: {
  propertyName: string;
  today: string;
  bookings: SummaryBooking[];
}) {
  const message = renderFullMessage(summaryVariables(propertyName, today, bookings));

  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
        <MessageCircle size={15} strokeWidth={1.75} className="text-sage" />
        Preview — today
      </div>
      <div className="rounded-[14px] bg-sage-bg px-4 py-3">
        <pre className="whitespace-pre-wrap break-words font-inter text-[13px] leading-relaxed text-ink">
          {message}
        </pre>
      </div>
      <p className="mt-2.5 text-[12px] text-ink-3">
        This is exactly what your staff receive each morning. You control the time and recipients, not the wording.
      </p>
    </div>
  );
}
