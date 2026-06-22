"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarSync, Image as ImageIcon, UserPlus, Zap } from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { QuickAddForm } from "@/components/forms/QuickAddForm";

/**
 * Add-booking sheet (03-APP-FLOW Flow A, ADD). The FAB opens it. The walk-in and
 * quick-add tiles lead to the Quick Add form; "From screenshot" pushes to the OCR
 * flow (Flow C); the channel tile is a later phase, shown disabled so the flow reads true.
 */
export interface AddBookingSheetProps {
  open: boolean;
  onClose: () => void;
}

type Step = "choose" | "quickadd";

export function AddBookingSheet({ open, onClose }: AddBookingSheetProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("choose");

  const close = () => {
    onClose();
    // Reset to the tile chooser after the close animation.
    setTimeout(() => setStep("choose"), 250);
  };

  const openScreenshot = () => {
    close();
    router.push("/bookings/from-screenshot");
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={step === "choose" ? "Add booking" : "New booking"}
      leading={
        step === "quickadd" ? (
          <button
            type="button"
            onClick={() => setStep("choose")}
            aria-label="Back"
            className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <ArrowLeft size={20} strokeWidth={1.75} />
          </button>
        ) : undefined
      }
    >
      {step === "choose" ? (
        <div className="grid grid-cols-2 gap-3 pb-2 pt-1">
          <Tile
            icon={<UserPlus size={22} strokeWidth={1.75} />}
            label="Walk-in guest"
            hint="Guest at the desk"
            onClick={() => setStep("quickadd")}
          />
          <Tile
            icon={<Zap size={22} strokeWidth={1.75} />}
            label="Quick add"
            hint="Direct or phone"
            onClick={() => setStep("quickadd")}
          />
          <Tile
            icon={<ImageIcon size={22} strokeWidth={1.75} />}
            label="From screenshot"
            hint="Read a booking"
            onClick={openScreenshot}
          />
          <Tile icon={<CalendarSync size={22} strokeWidth={1.75} />} label="Connect channel" hint="Coming soon" disabled />
        </div>
      ) : (
        <QuickAddForm onSaved={close} allSources />
      )}
    </Sheet>
  );
}

function Tile({
  icon,
  label,
  hint,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "flex flex-col items-start gap-2 rounded-card border border-hairline bg-surface p-4 text-left " +
        (disabled
          ? "cursor-not-allowed opacity-50"
          : "hover:border-amber-border hover:bg-amber-tint/40 active:bg-amber-tint")
      }
    >
      <span className="text-ink">{icon}</span>
      <span className="text-[14px] font-medium text-ink">{label}</span>
      <span className="text-[12px] text-ink-3">{hint}</span>
    </button>
  );
}
