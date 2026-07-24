"use client";

import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { metaFor, type NotificationRow as Row } from "@/lib/notifications";
import { formatDateIN } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * One notification row (03-APP-FLOW NOTE). Type icon + title + body + a short
 * timestamp. Unread carries an amber-tint fill and a left amber strip; read is a
 * plain surface. Tapping it marks it read (handled by the drawer). Sentence case,
 * no emoji (04-UIUX-BRIEF).
 */
const TONE_CLASS: Record<string, string> = {
  sage: "text-sage",
  amber: "text-amber",
  brick: "text-brick",
  "ink-2": "text-ink-2",
};

export function NotificationRowItem({ row, onTap }: { row: Row; onTap: (id: string) => void }) {
  const meta = metaFor(row.type);
  const Icon = meta.icon;
  const { properties } = useActiveProperty();
  // Only worth naming the property when the owner has more than one.
  const propertyPrefix =
    properties.length > 1 && row.property_id
      ? (properties.find((p) => p.id === row.property_id)?.name ?? null)
      : null;

  return (
    <button
      type="button"
      onClick={() => onTap(row.id)}
      className={cn(
        "relative flex w-full items-start gap-3 overflow-hidden rounded-card border px-4 py-3 text-left transition-colors",
        row.read
          ? "border-hairline bg-surface hover:bg-surface-muted"
          : "border-amber-border bg-amber-tint hover:bg-amber-tint/70",
      )}
    >
      {!row.read && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-amber" />}
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted",
          TONE_CLASS[meta.tone] ?? "text-ink-2",
        )}
      >
        <Icon size={17} strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[14px] font-medium text-ink">{row.title}</span>
          <span className="shrink-0 text-[12px] text-ink-3">{formatDateIN(row.created_at)}</span>
        </span>
        {row.body && (
          <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">
            {/* With more than one property, say WHICH one this is about (docs/12 P3).
                Account-level alerts (billing/renewals) carry no property and read
                exactly as before. */}
            {propertyPrefix && <span className="font-medium text-ink">{propertyPrefix}: </span>}
            {row.body}
          </span>
        )}
      </span>
    </button>
  );
}
