"use client";

import { useEffect, useState } from "react";
import { Ban, Check, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { NoteSheet } from "@/components/sheets/NoteSheet";
import { addDays, formatDateIN, formatINR } from "@/lib/utils";

/**
 * Action panel for the room calendar (C2). Appears when dates are selected (tap
 * or multi-drag); blocks/unblocks the nights and sets a per-night price. The
 * backdrop click clears the selection (Esc is handled by the grid). While it's
 * open the bottom-nav FAB is hidden (see RoomCalendar).
 */
export interface ActionPanelProps {
  /** Selected, ascending dates (tap or multi-drag), half-open booking nights. */
  dates: string[];
  /** True when every selected date is already blocked. */
  allBlocked: boolean;

  /** True when the selection is ONE continuous run of FREE nights (Book enabled). */
  canBook: boolean;

  /** True when the selection forms one unbroken run (drives the pill range). */
  contiguous: boolean;

  /** Current price for the selection (shared), or null/undefined if mixed/none. */
  currentPrice: number | null;

  /** Room's default nightly price, shown as the input placeholder. */
  defaultPrice: number;

  pending: boolean;

  /** Opens the booking flow (QuickAdd) with correct prefill. */
  onBook: () => void;

  /** Block/unblock the selected nights. */
  onToggleBlock: () => void;

  /** Persist per-night price override (null clears). */
  onSavePrice: (price: number | null) => void;

  /** Opens the note sheet; note persistence happens upstream. */
  onAddNote: (note: string) => void;

  onClose: () => void;
}

export function ActionPanel({
  dates,
  allBlocked,
  canBook,
  contiguous,
  currentPrice,
  defaultPrice,
  pending,
  onBook,
  onToggleBlock,
  onSavePrice,
  onAddNote,
  onClose,
}: ActionPanelProps) {
  const [price, setPrice] = useState(currentPrice != null ? String(currentPrice) : "");

  // Re-seed when the selection changes.
  useEffect(() => {
    setPrice(currentPrice != null ? String(currentPrice) : "");
  }, [currentPrice, dates.length]);

  const trimmed = price.trim();
  const parsed = trimmed === "" ? null : Number(trimmed);
  const priceValid = parsed === null || (Number.isFinite(parsed) && parsed >= 0);

  const [noteOpen, setNoteOpen] = useState(false);

  // When ActionPanel opens for a different selection, reset note sheet state.
  const firstSelected = dates[0];
  useEffect(() => {
    setNoteOpen(false);
  }, [dates.length, firstSelected]);

  // Pill copy: a contiguous run reads "3 nights" + the stay range "6 Aug – 9 Aug"
  // (check-in → check-out); a scattered set reads "4 nights selected" — no range.
  const nights = dates.length;
  const pillTitle = `${nights} ${nights === 1 ? "night" : "nights"}${contiguous ? "" : " selected"}`;
  const pillRange =
    nights > 0 ? `${formatDateIN(dates[0])} – ${formatDateIN(addDays(dates[nights - 1], 1))}` : "";

  return (
    <div className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label="Clear selection"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit dates"
        className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-[440px] rounded-t-sheet bg-surface px-5 pb-8 pt-4 shadow-[0_-8px_40px_rgba(31,29,27,0.18)]"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">{pillTitle}</h2>
            <p className="mt-0.5 text-[13px] text-ink-2">
              {contiguous ? pillRange : "Across separate dates"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Clear selection"
            className="-mr-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <Button type="button" fullWidth variant="ink" loading={pending} disabled={!canBook || pending} onClick={onBook}>
            Book these dates
          </Button>

          {!canBook && (
            <p className="text-[12px] text-ink-3">Pick one continuous stretch of free nights to book.</p>
          )}

          <Button
            type="button"
            fullWidth
            variant={allBlocked ? "sage" : "secondary"}
            loading={pending}
            onClick={onToggleBlock}
          >
            {allBlocked ? (
              <>
                <Check size={18} strokeWidth={1.75} />
                Open these dates
              </>
            ) : (
              <>
                <Ban size={18} strokeWidth={1.75} />
                Block these dates
              </>
            )}
          </Button>

          <Button type="button" fullWidth variant="secondary" disabled={pending} onClick={() => setNoteOpen(true)}>
            Add a note
          </Button>
        </div>

        <div className="mt-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Price per night"
                inputMode="numeric"
                placeholder={formatINR(defaultPrice)}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                error={priceValid ? undefined : "Enter a valid amount."}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={!priceValid || pending}
              onClick={() => onSavePrice(parsed)}
            >
              Save
            </Button>
          </div>
          <p className="mt-1.5 text-[12px] text-ink-3">Leave empty and save to use the room&apos;s usual price.</p>
        </div>
      </div>

      {noteOpen && (
        <NoteSheet
          open={noteOpen}
          onClose={() => setNoteOpen(false)}
          initialNote={null}
          onSave={(note: string) => {
            onAddNote(note);
            setNoteOpen(false);
          }}
        />
      )}
    </div>
  );
}

