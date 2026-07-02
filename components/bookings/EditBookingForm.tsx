"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Select, type SelectOption } from "@/components/ui/Select";
import { ConflictBanner } from "@/components/forms/ConflictBanner";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useUpdateBooking } from "@/lib/hooks/useBookingMutations";
import { findConflicts, getAvailableRooms, isRangeBlocked, isValidRange } from "@/lib/availability";
import {
  blockedDatesByRoom,
  bookingInputSchema,
  BookingConflictError,
  type ActiveBooking,
  type BookingInput,
  type ConflictDetails,
  type UpdateBookingInput,
} from "@/lib/bookings";
import { AppError } from "@/lib/errors";
import { formatDateIN, nightsBetween } from "@/lib/utils";

const toNumber = (v: unknown) => (v === "" || v == null ? undefined : Number(v));

const ALL_SOURCE_OPTIONS: SelectOption[] = [
  { value: "walk_in", label: "Walk-in" },
  { value: "call", label: "Phone call" },
  { value: "direct", label: "Direct" },
  { value: "airbnb", label: "Airbnb" },
  { value: "booking", label: "Booking.com" },
  { value: "agoda", label: "Agoda" },
  { value: "mmt", label: "MakeMyTrip" },
];

export interface EditBookingFormProps {
  booking: ActiveBooking;
  onSaved: () => void;
}

export function EditBookingForm({ booking, onSaved }: EditBookingFormProps) {
  const { data, isLoading } = useBookingsData();
  const update = useUpdateBooking();
  const rooms = data?.rooms ?? [];
  const bookings = data?.bookings ?? [];
  const blockedByRoom = blockedDatesByRoom(data?.overrides ?? []);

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
      roomId: booking.room_id,
      guestName: booking.guest_name,
      checkIn: booking.check_in,
      checkOut: booking.check_out,
      guestPhone: booking.guest_phone ?? undefined,
      totalGuests: booking.total_guests ?? undefined,
      totalAmount: booking.total_amount ?? undefined,
      paidAmount: booking.paid_amount ?? undefined,
      source: booking.source,
      notes: booking.notes ?? "",
    },
  });

  // Coerce to "" — a native date input can momentarily report undefined; an
  // undefined date must never reach the availability math (it would crash).
  const roomId = watch("roomId") ?? "";
  const checkIn = watch("checkIn") ?? "";
  const checkOut = watch("checkOut") ?? "";

  // Register fields that ALSO need a local ref (for .focus()). A plain
  // `{...register("x")} ref={localRef}` would OVERWRITE react-hook-form's ref —
  // the field never registers, RHF ignores its events, and submit sends
  // undefined (the "can't save a booking" bug). Merge both refs instead.
  const { ref: roomFieldRef, ...roomField } = register("roomId");
  const { ref: checkInFieldRef, ...checkInField } = register("checkIn");

  // Exclude the booking being edited from conflict checks (can't conflict with itself).
  const availableRooms = getAvailableRooms(rooms, bookings, checkIn, checkOut, booking.id, blockedByRoom);
  const roomOptions: SelectOption[] = availableRooms.map((r) => ({ value: r.id, label: r.name }));

  const liveConflicts = findConflicts(bookings, roomId, checkIn, checkOut, booking.id);
  const roomBlocked = isRangeBlocked(blockedByRoom.get(roomId) ?? [], checkIn, checkOut);
  const hasConflict = liveConflicts.length > 0 || roomBlocked;
  const nights = isValidRange(checkIn, checkOut) ? nightsBetween(checkIn, checkOut) : 0;

  // Keep the currently-assigned room visible even if temporarily unavailable.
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
    const input: UpdateBookingInput = { ...values, id: booking.id };
    update.mutate(input, {
      onSuccess: () => onSaved(),
      onError: (error) => {
        if (error instanceof BookingConflictError && error.conflict) {
          setConflict(error.conflict);
        } else {
          setFormError(
            error instanceof AppError ? error.friendly : "Something went wrong. Please try again.",
          );
        }
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-3 py-2" aria-busy="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-input animate-pulse rounded-pill bg-surface-muted" />
        ))}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
      <Input
        label="Guest name"
        placeholder="Who's staying"
        error={errors.guestName?.message}
        {...register("guestName")}
      />

      <Select
        label="Room"
        placeholder="Choose a room"
        options={roomOptions}
        error={errors.roomId?.message}
        {...roomField}
        ref={(el) => {
          roomFieldRef(el);
          roomRef.current = el;
        }}
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Check-in"
          type="date"
          error={errors.checkIn?.message}
          {...checkInField}
          ref={(el) => {
            checkInFieldRef(el);
            checkInRef.current = el;
          }}
        />
        <Input
          label="Check-out"
          type="date"
          min={checkIn}
          error={errors.checkOut?.message}
          {...register("checkOut")}
        />
      </div>

      {roomId && (
        <AvailabilityLine
          nights={nights}
          hasConflict={hasConflict}
          blocked={roomBlocked && liveConflicts.length === 0}
          blockerName={liveConflicts[0]?.guest_name}
        />
      )}

      <div className="space-y-4 rounded-card border border-hairline bg-surface-muted/40 px-4 py-3">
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
            label="Total amount"
            inputMode="numeric"
            placeholder="₹0"
            error={errors.totalAmount?.message}
            {...register("totalAmount", { setValueAs: toNumber })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Amount paid"
            inputMode="numeric"
            placeholder="₹0"
            error={errors.paidAmount?.message}
            {...register("paidAmount", { setValueAs: toNumber })}
          />
          <Select label="Source" options={ALL_SOURCE_OPTIONS} {...register("source")} />
        </div>
        <Textarea
          label="Note"
          placeholder="Anything to remember — early check-in, extra bed, allergies"
          rows={3}
          maxLength={500}
          error={errors.notes?.message}
          {...register("notes")}
        />
      </div>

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
        loading={update.isPending}
        disabled={!roomId || hasConflict || update.isPending}
      >
        Save changes
      </Button>
    </form>
  );
}

function AvailabilityLine({
  nights,
  hasConflict,
  blocked,
  blockerName,
}: {
  nights: number;
  hasConflict: boolean;
  blocked: boolean;
  blockerName?: string;
}) {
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
