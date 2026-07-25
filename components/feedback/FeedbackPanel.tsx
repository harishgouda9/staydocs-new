"use client";

import { CircleCheck, CircleX, Lock } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { cn, formatDateIN } from "@/lib/utils";
import { feedbackTimeOptions } from "@/lib/feedback";
import type { FeedbackData } from "@/lib/hooks/useFeedback";
import { FeedbackPreview } from "./FeedbackPreview";

/**
 * Guest feedback requests — presentational (no data hooks), so the Max/non-Max
 * branches and the preview are unit-testable in isolation (docs/12 P5 Part C).
 *
 * Free and Pro properties see the live preview plus a Max upsell; a Max property
 * gets the toggle, the checkout-day time, the review link, and the sent log.
 */
export function FeedbackPanel({
  data,
  enabled,
  sendTime,
  reviewUrl,
  dirty,
  saving,
  onChangeEnabled,
  onChangeSendTime,
  onChangeReviewUrl,
  onSave,
  onUpgrade,
}: {
  data: FeedbackData;
  enabled: boolean;
  sendTime: string;
  reviewUrl: string;
  dirty: boolean;
  saving: boolean;
  onChangeEnabled: (v: boolean) => void;
  onChangeSendTime: (v: string) => void;
  onChangeReviewUrl: (v: string) => void;
  onSave: () => void;
  onUpgrade: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-[14px] leading-relaxed text-ink-2">
        After checkout, StayDocs sends a WhatsApp message asking your guest to leave a review. Works
        for walk-in, phone and direct guests — booking sites already ask your online guests
        themselves.
      </p>

      <FeedbackPreview
        propertyName={data.propertyName}
        guestName={data.previewGuestName}
        reviewUrl={data.isMax ? reviewUrl : null}
      />

      {data.isMax ? (
        <>
          <section className="space-y-4 rounded-card border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium text-ink">Ask guests for feedback</p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  One message on the day they check out.
                </p>
              </div>
              <Toggle on={enabled} onChange={() => onChangeEnabled(!enabled)} />
            </div>

            <div className={cn("space-y-4 transition-opacity", !enabled && "opacity-60")}>
              <div>
                <Select
                  label="Send time on checkout day"
                  value={sendTime}
                  onChange={(e) => onChangeSendTime(e.target.value)}
                  options={feedbackTimeOptions()}
                  disabled={!enabled}
                />
                <p className="mt-1.5 text-[12px] text-ink-3">
                  Sent in IST, once, after the guest has checked out.
                </p>
              </div>

              <div>
                <Input
                  label="Review link"
                  value={reviewUrl}
                  onChange={(e) => onChangeReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                  inputMode="url"
                  disabled={!enabled}
                />
                <p className="mt-1.5 text-[12px] text-ink-3">Paste your Google review link.</p>
              </div>
            </div>

            <p className="rounded-card bg-surface-muted px-3.5 py-3 text-[12px] leading-relaxed text-ink-2">
              Guests are asked at check-in if they&apos;d like a message — only guests who say yes
              get one.
            </p>

            <Button onClick={onSave} disabled={!dirty || saving} loading={saving} fullWidth>
              Save
            </Button>
          </section>

          <SentLog log={data.log} />
        </>
      ) : (
        <MaxUpsell onUpgrade={onUpgrade} />
      )}
    </div>
  );
}

/** Every request we've sent, newest first. Guest refs are masked at write time. */
function SentLog({ log }: { log: FeedbackData["log"] }) {
  return (
    <section className="space-y-3 rounded-card border border-hairline bg-surface p-4">
      <div>
        <p className="text-[15px] font-medium text-ink">Requests sent</p>
        <p className="mt-0.5 text-[13px] text-ink-2">The last few messages we sent your guests.</p>
      </div>

      {log.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline px-4 py-5 text-center text-[13px] text-ink-3">
          Nothing sent yet.
        </p>
      ) : (
        <ul className="divide-y divide-hairline">
          {log.map((row) => {
            const sent = row.status === "sent";
            return (
              <li key={row.id} className="flex items-center gap-3 py-2.5">
                {sent ? (
                  <CircleCheck size={16} strokeWidth={1.75} className="shrink-0 text-sage" />
                ) : (
                  <CircleX size={16} strokeWidth={1.75} className="shrink-0 text-brick" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-ink">{row.guest_ref}</p>
                  <p className="text-[12px] text-ink-3">{formatDateIN(row.send_date)}</p>
                </div>
                <span className={cn("shrink-0 text-[12px]", sent ? "text-sage" : "text-brick")}>
                  {sent ? "Delivered" : "Didn't send"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function MaxUpsell({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <section className="rounded-card border border-amber-border bg-amber-tint p-5 text-center">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface text-amber">
        <Lock size={20} strokeWidth={1.75} />
      </span>
      <div className="mt-3 flex items-center justify-center gap-2">
        <p className="text-[16px] font-semibold text-ink">Guest feedback requests</p>
        <span className="rounded-pill bg-amber px-2 py-0.5 text-[11px] font-medium text-surface">
          Max
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
        More reviews, without asking anyone by hand. Upgrade this property to Max to turn it on.
      </p>
      <Button onClick={onUpgrade} className="mt-4" fullWidth>
        See plans
      </Button>
    </section>
  );
}

function Toggle({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-pill transition-colors disabled:opacity-50",
        on ? "bg-sage" : "bg-hairline",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-6 rounded-full bg-surface shadow-sm transition-transform",
          on ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}
