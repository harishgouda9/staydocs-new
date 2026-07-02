"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, Plus } from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { UpgradeModal } from "@/components/billing/UpgradeModal";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useCreateRoom, useUpdateRoom } from "@/lib/hooks/useRoomMutations";
import { AppError } from "@/lib/errors";
import { formatINR } from "@/lib/utils";
import type { RoomRow } from "@/lib/bookings";

/**
 * Settings → Rooms (TODO Step 3). Lists the owner's rooms; tapping one edits
 * it, the CTA below adds one. Works in demo mode (localStorage store) and
 * account mode (server action) through the same hooks. Hitting the free-plan
 * room cap opens the shared UpgradeModal — the same upsell bookings use.
 */
export function RoomsSettings() {
  const { data, isLoading } = useBookingsData();
  const rooms = data?.rooms ?? [];

  const [sheet, setSheet] = useState<{ mode: "add" } | { mode: "edit"; room: RoomRow } | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-5 px-6 py-7 pb-nav">
      <div className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        <div>
          <h1 className="text-[18px] font-semibold text-ink">Rooms</h1>
          <p className="text-[12px] text-ink-3">Add a room or change its usual price.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-16 animate-pulse rounded-card bg-surface-muted" />
          <div className="h-16 animate-pulse rounded-card bg-surface-muted" />
          <div className="h-16 animate-pulse rounded-card bg-surface-muted" />
        </div>
      ) : (
        <section
          aria-label="Your rooms"
          className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface"
        >
          {rooms.map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => setSheet({ mode: "edit", room })}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-muted/60"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-sage-bg text-sage">
                <BedDouble size={18} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink">{room.name}</span>
                <span className="block text-[13px] text-ink-2">
                  Sleeps {room.capacity} · {formatINR(room.default_price)} per night
                </span>
              </span>
            </button>
          ))}
          {rooms.length === 0 && (
            <p className="px-4 py-6 text-center text-[13px] text-ink-3">
              No rooms yet — add your first room below.
            </p>
          )}
        </section>
      )}

      <Button type="button" fullWidth onClick={() => setSheet({ mode: "add" })}>
        <Plus size={18} strokeWidth={1.75} />
        Add a room
      </Button>

      {sheet && (
        <RoomSheet
          room={sheet.mode === "edit" ? sheet.room : null}
          onClose={() => setSheet(null)}
          onQuota={(message) => {
            setSheet(null);
            setUpgrade(message);
          }}
        />
      )}

      <UpgradeModal open={!!upgrade} message={upgrade ?? ""} onClose={() => setUpgrade(null)} />
    </main>
  );
}

/** Add/edit form in a bottom sheet — three fields, validated at the boundary. */
function RoomSheet({
  room,
  onClose,
  onQuota,
}: {
  /** Room being edited, or null to add a new one. */
  room: RoomRow | null;
  onClose: () => void;
  onQuota: (message: string) => void;
}) {
  const create = useCreateRoom();
  const update = useUpdateRoom();
  const pending = create.isPending || update.isPending;

  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room ? String(room.capacity) : "2");
  const [price, setPrice] = useState(room ? String(room.default_price) : "");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    setError(null);
    const input = {
      name,
      capacity: Number(capacity),
      defaultPrice: price.trim() === "" ? 0 : Number(price),
    };
    const callbacks = {
      onSuccess: () => onClose(),
      onError: (err: Error) => {
        if (err instanceof AppError && err.kind === "QuotaExceeded") {
          onQuota(err.friendly);
        } else {
          setError(err instanceof AppError ? err.friendly : "Something went wrong. Please try again.");
        }
      },
    };
    if (room) update.mutate({ ...input, id: room.id }, callbacks);
    else create.mutate(input, callbacks);
  };

  return (
    <Sheet open onClose={onClose} title={room ? "Edit room" : "Add a room"}>
      <form
        className="space-y-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Input
          label="Room name"
          placeholder="What you call this room"
          autoFocus={!room}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Sleeps"
            inputMode="numeric"
            placeholder="2"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
          <Input
            label="Usual price per night"
            inputMode="numeric"
            placeholder="₹0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>

        {error && <p className="text-[13px] text-brick">{error}</p>}

        <Button type="submit" fullWidth loading={pending} disabled={pending}>
          {room ? "Save changes" : "Add room"}
        </Button>
      </form>
    </Sheet>
  );
}
