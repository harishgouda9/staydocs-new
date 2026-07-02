"use client";

import { useEffect, useState } from "react";
import { Ban, Check, X } from "lucide-react";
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
      {/* Non-modal bottom bar — deliberately NO full-screen backdrop, so the
          calendar stays tappable while it's open. That's what lets the owner keep
          building the selection: tap more dates to add/remove (a continuous run
          OR scattered dates), then book / block / note them. Dismiss with the ✕
          here or the Escape key. */}
      {/* Compact bottom toolbar (still bottom, slimmer so dates remain visible). */}
      <div
        role="dialog"
        aria-label="Edit dates"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[440px] border-t border-hairline bg-surface px-3 py-2 shadow-[0_-8px_40px_rgba(31,29,27,0.18)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-ink">{pillTitle}</h2>
            <p className="truncate text-[12px] text-ink-2">{contiguous ? pillRange : "Across separate dates"}</p>
            {!canBook && <p className="mt-1 text-[11px] text-ink-3">Pick one continuous stretch of free nights to book.</p>}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Clear selection"
            className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-12 items-center gap-2">
          {/* Book */}
          <div className="col-span-5">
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

          {/* Block/Open */}
          <div className="col-span-4">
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
                  Open
                </>
              ) : (
                <>
                  <Ban size={16} strokeWidth={1.75} />
                  Block these dates
                </>
              )}
            </Button>
          </div>

          {/* Note */}
          <div className="col-span-3">
            <Button type="button" fullWidth variant="secondary" disabled={pending} onClick={() => setNoteOpen(true)}>
              Add a note
            </Button>
          </div>

          {/* Price + Save */}
          <div className="col-span-12 flex items-end gap-2">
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

          <p className="col-span-12 mt-1 text-[11px] text-ink-3">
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

