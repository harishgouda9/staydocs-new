"use client";

import { useState } from "react";
import { Check, Zap } from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { createRoomTypeGroup, switchOtaToChannex } from "@/lib/actions/channex";
import type { RoomLite } from "@/lib/hooks/useChannels";
import { SWITCH_BENEFIT } from "./instantSyncCopy";
import { cn } from "@/lib/utils";

/**
 * Instant-sync flows (CX3): group rooms into one bookable category, and confirm
 * the calendar-link → instant-sync switchover. Owner language only — never
 * "Channex", "ARI", "API" or "iCal" (04-UIUX-BRIEF §3, 09 CX3 copy rule).
 */

// ── Add a room group ──────────────────────────────────────────────────────────

export function AddRoomGroupFlow({
  open,
  onClose,
  propertyId,
  rooms,
  takenRoomIds,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  propertyId: string;
  rooms: RoomLite[];
  /** Rooms already in another group — shown disabled (one group per room). */
  takenRoomIds: string[];
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [occupancy, setOccupancy] = useState("2");
  const [rate, setRate] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taken = new Set(takenRoomIds);
  const rateValue = Number(rate);
  const canSave =
    name.trim().length > 0 && picked.length > 0 && Number.isFinite(rateValue) && rateValue > 0 && !pending;

  function reset() {
    setName("");
    setPicked([]);
    setOccupancy("2");
    setRate("");
    setError(null);
    setPending(false);
  }

  function close() {
    reset();
    onClose();
  }

  async function submit() {
    setPending(true);
    setError(null);
    const result = await createRoomTypeGroup({
      propertyId,
      name: name.trim(),
      roomIds: picked,
      occupancy: Number(occupancy),
      baseRate: rateValue,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.friendly);
      return;
    }
    onCreated();
    close();
  }

  return (
    <Sheet open={open} onClose={close} title="Add a room group">
      <div className="space-y-5 pt-1">
        <p className="text-[13px] text-ink-2">
          Rooms in one group are sold as the same category online — guests book the group, and any free
          room in it takes the stay.
        </p>

        <Input
          label="Group name"
          placeholder="Deluxe room"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Which rooms are in this group?</p>
          <div className="space-y-2">
            {rooms.map((r) => {
              const disabled = taken.has(r.id);
              const checked = picked.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setPicked((prev) =>
                      prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                    )
                  }
                  className={cn(
                    "flex w-full items-center justify-between rounded-pill border px-4 py-3 text-left text-[14px]",
                    disabled
                      ? "border-hairline bg-surface-muted text-ink-3"
                      : checked
                        ? "border-sage bg-sage-bg text-ink"
                        : "border-hairline bg-surface text-ink-2",
                  )}
                >
                  <span>
                    {r.name}
                    {disabled && <span className="ml-2 text-[12px] text-ink-3">in another group</span>}
                  </span>
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full border",
                      checked ? "border-sage bg-sage text-surface" : "border-hairline",
                    )}
                  >
                    {checked && <Check size={13} strokeWidth={2} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Sleeps"
            value={occupancy}
            onChange={(e) => setOccupancy(e.target.value)}
            options={["1", "2", "3", "4", "5", "6"].map((n) => ({ value: n, label: n }))}
          />
          <Input
            label="Nightly price (₹)"
            placeholder="1500"
            inputMode="numeric"
            value={rate}
            onChange={(e) => setRate(e.target.value.replace(/[^\d]/g, ""))}
          />
        </div>

        {error && <p className="text-[13px] text-brick">{error}</p>}

        <Button fullWidth onClick={submit} disabled={!canSave} loading={pending}>
          {pending ? "Saving…" : "Save room group"}
        </Button>
      </div>
    </Sheet>
  );
}

// ── Switch a site from calendar link to instant sync ─────────────────────────

export function SwitchToInstantConfirm({
  open,
  onClose,
  channelId,
  message,
  onSwitched,
  onFailed,
}: {
  open: boolean;
  onClose: () => void;
  /** The calendar-link channel being switched (from the server's refusal). */
  channelId: string | null;
  /** The server's friendly copy, e.g. "This property already syncs Booking.com by calendar link. Switch it to instant sync?" */
  message: string;
  onSwitched: () => void;
  onFailed: (friendly: string) => void;
}) {
  const [pending, setPending] = useState(false);
  if (!open || !channelId) return null;

  async function confirm() {
    if (!channelId) return;
    setPending(true);
    const result = await switchOtaToChannex(channelId);
    setPending(false);
    if (!result.ok) {
      onFailed(result.friendly);
      onClose();
      return;
    }
    onSwitched();
    onClose();
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Switch to instant sync" className="fixed inset-0 z-50 flex items-center justify-center px-6">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-ink/40" />
      <div className="relative w-full max-w-[360px] rounded-card bg-surface p-6 text-center shadow-lg">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-sage-bg text-sage">
          <Zap size={20} strokeWidth={1.75} />
        </span>
        <p className="mt-4 text-[17px] font-semibold text-ink">Switch to instant sync?</p>
        <p className="mt-1.5 text-[14px] text-ink-2">{message}</p>
        {/* One line from the hero copy — the benefit that answers "why bother"
            right at the moment of decision (docs/12 P4 step 4). */}
        <p className="mt-3 flex items-start gap-2 text-left text-[13px] text-ink">
          <Zap size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sage" />
          {SWITCH_BENEFIT}
        </p>
        <p className="mt-2 text-[13px] text-ink-3">
          The calendar link stops pulling so bookings never arrive twice. Your existing bookings stay
          exactly where they are.
        </p>
        <div className="mt-5 space-y-2.5">
          <Button fullWidth onClick={confirm} loading={pending}>
            {pending ? "Switching…" : "Switch to instant sync"}
          </Button>
          <Button variant="ghost" fullWidth onClick={onClose} disabled={pending}>
            Keep the calendar link
          </Button>
        </div>
      </div>
    </div>
  );
}
