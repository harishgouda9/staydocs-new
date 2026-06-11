"use client";

import { Sheet } from "@/components/sheets/Sheet";
import { QuickAddForm } from "@/components/forms/QuickAddForm";

export interface BookingQuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  checkIn: string;
  checkOut: string;
}

export function BookingQuickAddSheet({
  open,
  onClose,
  roomId,
  checkIn,
  checkOut,
}: BookingQuickAddSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Book these dates">
      <QuickAddForm
        onSaved={onClose}
        submitLabel="Book these dates"
        prefill={{
          roomId,
          checkIn,
          checkOut,
          // The booking source isn't shown in this flow; pick a sensible default.
          source: "direct",
        }}
      />
    </Sheet>
  );
}
