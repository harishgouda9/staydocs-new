"use client";

import { useEffect, useMemo, useState } from "react";
import { Sheet } from "@/components/sheets/Sheet";
import { Button } from "@/components/ui/Button";

export interface NoteSheetProps {
  open: boolean;
  onClose: () => void;
  /** Pre-fill current note text (can be null/undefined). */
  initialNote?: string | null;
  /** Called with the textarea value on Save. Empty string clears. */
  onSave: (note: string) => void;
  /** Optional title override. */
  title?: string;
}

export function NoteSheet({ open, onClose, initialNote, onSave, title }: NoteSheetProps) {
  const [value, setValue] = useState<string>(initialNote ?? "");

  useEffect(() => {
    if (!open) return;
    setValue(initialNote ?? "");
  }, [open, initialNote]);

  const trimmed = useMemo(() => value.trim(), [value]);
  const canSave = trimmed.length > 0 || value.length > 0;

  return (
    <Sheet open={open} onClose={onClose} title={title ?? "Add a note"}>
      <div className="space-y-3">
        <label className="text-[13px] font-medium text-ink-2">Note</label>
        <textarea
          aria-label="Note"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Add a short note for these dates"
          className="h-28 w-full resize-none rounded-card border border-hairline bg-surface-muted/40 px-4 py-3 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
        />
        <p className="text-[12px] text-ink-3">Notes are saved per date and do not depend on block or price.</p>

        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="ink"
            fullWidth
            onClick={() => onSave(value)}
            disabled={!canSave}
          >
            Save
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
