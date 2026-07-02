"use client";

import { useEffect, useState } from "react";
import { Ban, Check, StickyNote, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { NoteSheet } from "@/components/sheets/NoteSheet";
import { addDays, formatDateIN, formatINR } from "@/lib/utils";

/**
 * Action panel for the room calendar (C2). Appears when dates are selected and
 * acts on the WHOLE selection — book (one continuous free run), block/unblock,
 * note, or price the nights.
 *
 * It is a NON-MODAL bottom bar (no full-screen backdrop) on purpose: the calendar
 * behind it stays tappable, so the owner can keep adding/removing dates — a
 * continuous run or scattered dates — while it's open. Clear with the ✕ here or
 * the Escape key (handled by the grid). The bottom-nav FAB is hidden while it's
 * open (see RoomCalendar).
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
    <>
      {/* Non-modal bottom drawer — deliberately NO full-screen backdrop, so the
          calendar stays tappable while it's open. That's what lets the owner keep
          building the selection: tap more dates to add/remove (a continuous run
          OR scattered dates), then book / block / note them. Dismiss with the ✕
          here or the Escape key. Rounded-sheet top + grab handle read as a
          drawer; hierarchy is one ink hero action, then quieter tools. */}
      <div
        role="dialog"
        aria-label="Edit dates"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[440px] rounded-t-sheet border-t border-hairline bg-surface px-4 pb-4 pt-2 shadow-[0_-12px_48px_rgba(31,29,27,0.16)]"
      >
        <div aria-hidden className="mx-auto mb-2.5 h-1 w-9 rounded-pill bg-hairline" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-pill bg-sage" />
              <h2 className="truncate text-[15px] font-semibold text-ink">{pillTitle}</h2>
            </div>
            <p className="mt-0.5 truncate pl-4 text-[12px] text-ink-2">
              {contiguous ? pillRange : "Across separate dates"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Clear selection"
            className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {!canBook && (
          <p className="mt-1.5 text-[12px] text-ink-3">
            Pick one continuous stretch of free nights to book.
          </p>
        )}

        {/* Hero action */}
        <div className="mt-3">
          <Button
            type="button"
            fullWidth
            variant="ink"
            loading={pending}
            disabled={!canBook || pending}
            onClick={onBook}
          >
            Book these dates
          </Button>
        </div>

        {/* Quieter tools — block/open and note, equal weight */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            type="button"
            fullWidth
            variant={allBlocked ? "sage" : "secondary"}
            loading={pending}
            onClick={onToggleBlock}
          >
            {allBlocked ? (
              <>
                <Check size={16} strokeWidth={1.75} />
                Open these dates
              </>
            ) : (
              <>
                <Ban size={16} strokeWidth={1.75} />
                Block these dates
              </>
            )}
          </Button>
          <Button
            type="button"
            fullWidth
            variant="secondary"
            disabled={pending}
            onClick={() => setNoteOpen(true)}
          >
            <StickyNote size={16} strokeWidth={1.75} />
            Add a note
          </Button>
        </div>

        {/* Price, set apart on a muted card so it reads as its own tool */}
        <div className="mt-3 rounded-card bg-surface-muted/60 p-3">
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
          <p className="mt-1.5 text-[11px] text-ink-3">
            Leave empty to use the room&apos;s usual price.
          </p>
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
    </>
  );
}

