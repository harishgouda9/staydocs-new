"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select, type SelectOption } from "@/components/ui/Select";
import { ConflictBanner } from "@/components/forms/ConflictBanner";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useCreateBooking } from "@/lib/hooks/useBookingMutations";
import { cryptoId } from "@/lib/hooks/optimistic";
import { findConflicts, getAvailableRooms, isRangeBlocked } from "@/lib/availability";
import {
  blockedDatesByRoom,
  bookingInputSchema,
  BookingConflictError,
  type BookingInput,
  type ConflictDetails,
} from "@/lib/bookings";
import { AppError } from "@/lib/errors";
import { addDays, formatDateIN, nightsBetween, todayIST } from "@/lib/utils";

/** Optional → number; "" becomes undefined so the schema sees no value, not NaN. */
const toNumber = (v: unknown) => (v === "" || v == null ? undefined : Number(v));

const SOURCE_OPTIONS: SelectOption[] = [
  { value: "walk_in", label: "Walk-in" },
  { value: "call", label: "Phone call" },
  { value: "direct", label: "Direct" },
];

export interface QuickAddFormProps {
  /** Called after a booking saves — the sheet closes and Today shows the card. */
  onSaved: () => void;
}

/**
 * Quick Add — the hero flow (03-APP-FLOW Flow A, F1). Required: guest + room +
 * dates. The room dropdown shows only AVAILABLE rooms for the chosen dates, and
 * a live line (Layer 1) confirms availability or names the blocking guest. Save
 * is disabled on a conflict; the server (Layer 2/3) is the final authority.
 */
export function QuickAddForm({ onSaved }: QuickAddFormProps) {
  const { data, isLoading } = useBookingsData();
  const create = useCreateBooking();
  const rooms = data?.rooms ?? [];
  const bookings = data?.bookings ?? [];
  const blockedByRoom = blockedDatesByRoom(data?.overrides ?? []);

  const [today] = useState(todayIST);
  const [clientId] = useState(cryptoId);
  const [conflict, setConflict] = useState<ConflictDetails | null>(null);
  const [showConflictDetail, setShowConflictDetail] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const roomRef = useRef<HTMLSelectElement>(null);
  const checkInRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<BookingInput>({
    resolver: zodResolver(bookingInputSchema),
    defaultValues: {
      clientId,
      roomId: "",
      guestName: "",
      checkIn: today,
      checkOut: addDays(today, 1),
      source: "walk_in",
    },
  });

  const roomId = watch("roomId");
  const checkIn = watch("checkIn");
  const checkOut = watch("checkOut");

  const availableRooms = getAvailableRooms(rooms, bookings, checkIn, checkOut, undefined, blockedByRoom);
  const roomOptions: SelectOption[] = availableRooms.map((r) => ({ value: r.id, label: r.name }));

  const liveConflicts = findConflicts(bookings, roomId, checkIn, checkOut);
  const roomBlocked = isRangeBlocked(blockedByRoom.get(roomId) ?? [], checkIn, checkOut);
  const hasConflict = liveConflicts.length > 0 || roomBlocked;
  const nights = nightsBetween(checkIn, checkOut);

  // Keep a now-unavailable selection visible (marked) instead of silently vanishing.
  if (roomId && !availableRooms.some((r) => r.id === roomId)) {
    const selected = rooms.find((r) => r.id === roomId);
    if (selected) {
      const reason = liveConflicts.length > 0 ? "booked" : "blocked";
      roomOptions.push({ value: selected.id, label: `${selected.name} — ${reason}` });
    }
  }

  const onSubmit = (values: BookingInput) => {
    setConflict(null);
    setShowConflictDetail(false);
    setFormError(null);
    create.mutate(values, {
      onSuccess: () => onSaved(),
      onError: (error) => {
        if (error instanceof BookingConflictError && error.conflict) {
          setConflict(error.conflict);
        } else {
          setFormError(error instanceof AppError ? error.friendly : "Something went wrong. Please try again.");
        }
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-3 py-2" aria-busy="true">
        <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
        <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
        <div className="h-input animate-pulse rounded-pill bg-surface-muted" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
      <Input
        label="Guest name"
        placeholder="Who's staying"
        autoFocus
        error={errors.guestName?.message}
        {...register("guestName")}
      />

      <Select
        label="Room"
        placeholder={availableRooms.length === 0 ? "No rooms free for these dates" : "Choose a room"}
        options={roomOptions}
        error={errors.roomId?.message}
        {...register("roomId")}
        ref={roomRef}
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Check-in"
          type="date"
          error={errors.checkIn?.message}
          {...register("checkIn")}
          ref={checkInRef}
        />
        <Input
          label="Check-out"
          type="date"
          min={checkIn}
          error={errors.checkOut?.message}
          {...register("checkOut")}
        />
      </div>

      <AvailabilityLine
        roomId={roomId}
        nights={nights}
        hasConflict={hasConflict}
        blocked={roomBlocked && liveConflicts.length === 0}
        blockerName={liveConflicts[0]?.guest_name}
      />

      <details className="rounded-card border border-hairline bg-surface-muted/40 px-4 py-3">
        <summary className="cursor-pointer select-none text-[14px] font-medium text-ink-2">
          Add phone, guests or amount
        </summary>
        <div className="mt-3 space-y-4">
          <Input label="Phone" type="tel" inputMode="tel" placeholder="Optional" {...register("guestPhone")} />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Guests"
              inputMode="numeric"
              placeholder="1"
              error={errors.totalGuests?.message}
              {...register("totalGuests", { setValueAs: toNumber })}
            />
            <Input
              label="Amount paid"
              inputMode="numeric"
              placeholder="₹0"
              error={errors.paidAmount?.message}
              {...register("paidAmount", { setValueAs: toNumber })}
            />
          </div>
          <Select label="Source" options={SOURCE_OPTIONS} {...register("source")} />
        </div>
      </details>

      {conflict && (
        <div className="space-y-2">
          <ConflictBanner
            conflict={conflict}
            onPickAnotherRoom={() => {
              setValue("roomId", "");
              setConflict(null);
              setShowConflictDetail(false);
              roomRef.current?.focus();
            }}
            onChangeDates={() => {
              setConflict(null);
              setShowConflictDetail(false);
              checkInRef.current?.focus();
            }}
            onViewConflict={() => setShowConflictDetail((v) => !v)}
          />
          {showConflictDetail && (
            <p className="px-1 text-[13px] text-ink-2">
              {conflict.guestName} · {formatDateIN(conflict.checkIn)} – {formatDateIN(conflict.checkOut)}
            </p>
          )}
        </div>
      )}

      {formError && <p className="text-[13px] text-brick">{formError}</p>}

      <Button
        type="submit"
        fullWidth
        loading={create.isPending}
        disabled={!roomId || hasConflict || create.isPending}
      >
        Add booking
      </Button>
    </form>
  );
}

function AvailabilityLine({
  roomId,
  nights,
  hasConflict,
  blocked,
  blockerName,
}: {
  roomId: string;
  nights: number;
  hasConflict: boolean;
  blocked: boolean;
  blockerName?: string;
}) {
  if (!roomId) {
    return <p className="text-[13px] text-ink-3">Pick a room to check availability.</p>;
  }
  if (blocked) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-brick">
        <CircleAlert size={16} strokeWidth={1.75} />
        You blocked these dates for this room
      </p>
    );
  }
  if (hasConflict) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-brick">
        <CircleAlert size={16} strokeWidth={1.75} />
        Booked — conflicts with {blockerName}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-[13px] font-medium text-sage">
      <CircleCheck size={16} strokeWidth={1.75} />
      Available{nights > 0 ? ` · ${nights} ${nights === 1 ? "night" : "nights"}` : ""}
    </p>
  );
}
