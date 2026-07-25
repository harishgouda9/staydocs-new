"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Select, type SelectOption } from "@/components/ui/Select";
import { ConflictBanner } from "@/components/forms/ConflictBanner";
import { UpgradeModal } from "@/components/billing/UpgradeModal";
import { PropertyScopeNote } from "@/components/property/PropertyScopeNote";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { useBookingsData } from "@/lib/hooks/useBookingsData";
import { useCreateBooking } from "@/lib/hooks/useBookingMutations";
import { useOnlineStatus } from "@/lib/offline/online";
import { cryptoId } from "@/lib/hooks/optimistic";
import { findConflicts, getAvailableRooms, isRangeBlocked, isValidRange } from "@/lib/availability";
import {
  blockedDatesByRoom,
  bookingInputSchema,
  BookingConflictError,
  type BookingInput,
  type ConflictDetails,
  type ActiveBooking,
} from "@/lib/bookings";
import { AppError } from "@/lib/errors";
import { addDays, formatDateIN, nightsBetween, todayIST } from "@/lib/utils";

/** Optional → number; "" becomes undefined so the schema sees no value, not NaN. */
const toNumber = (v: unknown) => (v === "" || v == null ? undefined : Number(v));

/** The three hero sources (walk-in flow). */
const SOURCE_OPTIONS: SelectOption[] = [
  { value: "walk_in", label: "Walk-in" },
  { value: "call", label: "Phone call" },
  { value: "direct", label: "Direct" },
];

/** All sources incl. OTAs — used when reviewing a screenshot read (Flow C). */
const ALL_SOURCE_OPTIONS: SelectOption[] = [
  ...SOURCE_OPTIONS,
  { value: "airbnb", label: "Airbnb" },
  { value: "booking", label: "Booking.com" },
  { value: "agoda", label: "Agoda" },
  { value: "mmt", label: "MakeMyTrip" },
];

export interface QuickAddFormProps {
  /** Called after a booking saves — the sheet closes and Today shows the card. */
  onSaved: () => void;
  /** Prefilled values (OCR review / manual fallback). Required fields fall back to sensible defaults. */
  prefill?: Partial<BookingInput>;
  /** Form field keys (guestName/checkIn/…/roomId) to flag with an amber dot. */
  lowConfidence?: string[];
  /** OCR room text to fuzzy-match to one of the owner's rooms on load. */
  roomHint?: string;
  /** Offer all sources (incl. OTAs) — true for a screenshot review. */
  allSources?: boolean;
  /** Show the phone/guests/amount fields expanded (a review screen wants them visible). */
  expandDetails?: boolean;
  /** Submit button label. Defaults to "Add booking". */
  submitLabel?: string;
}

/**
 * Quick Add — the hero flow (03-APP-FLOW Flow A, F1) and the shared booking form
 * behind OCR review + manual fallback (Flow C). Required: guest + room + dates.
 * The room dropdown shows only AVAILABLE rooms for the chosen dates, and a live
 * line (Layer 1) confirms availability or names the blocking guest. Save is
 * disabled on a conflict; the server (Layer 2/3) is the final authority — so a
 * screenshot read saves through the exact same conflict-checked path.
 */
export function QuickAddForm({
  onSaved,
  prefill,
  lowConfidence,
  roomHint,
  allSources = false,
  expandDetails = false,
  submitLabel = "Add booking",
}: QuickAddFormProps) {
  const { data, isLoading } = useBookingsData();
  const create = useCreateBooking();
  const online = useOnlineStatus();
  // Memoised so the roomHint effect's deps are stable (a fresh `?? []` each render
  // would otherwise re-run it every render).
  const rooms = useMemo(() => data?.rooms ?? [], [data?.rooms]);
  const bookings = data?.bookings ?? [];
  const blockedByRoom = blockedDatesByRoom(data?.overrides ?? []);

  const [today] = useState(todayIST);
  const [clientId] = useState(cryptoId);
  const [conflict, setConflict] = useState<ConflictDetails | null>(null);
  const [showConflictDetail, setShowConflictDetail] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const roomRef = useRef<HTMLSelectElement>(null);
  const checkInRef = useRef<HTMLInputElement>(null);
  const matchedRoomHint = useRef(false);

  const flagged = (key: string) => lowConfidence?.includes(key) ?? false;
  const sourceOptions = allSources ? ALL_SOURCE_OPTIONS : SOURCE_OPTIONS;
  // The property this save lands on, latched when the form opened (docs/12 P3).
  const capturedPropertyId = useCapturedPropertyId();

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
      // LAYER 1 (docs/12 P3): the property is captured HERE, when the form opens,
      // and travels with the save. Switching properties mid-flow cannot retarget
      // this booking — the server re-proves the room belongs to it (Layer 2).
      propertyId: capturedPropertyId ?? "",
      roomId: prefill?.roomId ?? "",
      guestName: prefill?.guestName ?? "",
      checkIn: prefill?.checkIn ?? today,
      checkOut: prefill?.checkOut ?? addDays(today, 1),
      guestPhone: prefill?.guestPhone,
      totalGuests: prefill?.totalGuests,
      totalAmount: prefill?.totalAmount,
      paidAmount: prefill?.paidAmount,
      source: prefill?.source ?? "walk_in",
      notes: prefill?.notes ?? "",
    },
  });

  // The property list may still be loading when defaultValues are read, so adopt
  // the captured id as soon as it resolves — the form must never submit "".
  useEffect(() => {
    if (capturedPropertyId) setValue("propertyId", capturedPropertyId);
  }, [capturedPropertyId, setValue]);

  // Coerce to "" — a native date input can momentarily report undefined while the
  // picker is open; an undefined date must never reach the availability math.
  const roomId = watch("roomId") ?? "";
  const checkIn = watch("checkIn") ?? "";
  const checkOut = watch("checkOut") ?? "";

  // Register fields that ALSO need a local ref (for .focus()). A plain
  // `{...register("x")} ref={localRef}` would OVERWRITE react-hook-form's ref —
  // the field never registers, RHF ignores its events, and submit sends
  // undefined (the "can't save a booking" bug). Merge both refs instead.
  const { ref: roomFieldRef, ...roomField } = register("roomId");
  const { ref: checkInFieldRef, ...checkInField } = register("checkIn");

  // Best-effort: preselect the room whose name matches the OCR room hint.
  useEffect(() => {
    if (matchedRoomHint.current || roomId || !roomHint || rooms.length === 0) return;
    const hint = roomHint.toLowerCase();
    const match = rooms.find(
      (r) => r.name.toLowerCase().includes(hint) || hint.includes(r.name.toLowerCase()),
    );
    if (match) {
      matchedRoomHint.current = true;
      setValue("roomId", match.id);
    }
  }, [roomHint, roomId, rooms, setValue]);

  const availableRooms = getAvailableRooms(rooms, bookings, checkIn, checkOut, undefined, blockedByRoom);
  const roomOptions: SelectOption[] = availableRooms.map((r) => ({ value: r.id, label: r.name }));

  const rangeValid = isValidRange(checkIn, checkOut);

  // Both helpers return "no conflict" for an invalid/mid-selection range, so a
  // datepicker's transient empty value never disables Save. If the chosen room
  // becomes unavailable we KEEP the selection (marked "— booked/blocked" below)
  // rather than silently switching rooms — the owner must see and resolve it.
  const liveConflicts = findConflicts(bookings, roomId, checkIn, checkOut);
  const roomBlocked = isRangeBlocked(blockedByRoom.get(roomId) ?? [], checkIn, checkOut);
  const hasConflict = liveConflicts.length > 0 || roomBlocked;

  const nights = rangeValid ? nightsBetween(checkIn, checkOut) : 0;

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
        } else if (error instanceof AppError && error.kind === "QuotaExceeded") {
          setUpgrade(error.friendly);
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

  const extraFields = (
    <div className="space-y-4">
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
          flag={flagged("totalAmount")}
          error={errors.totalAmount?.message}
          {...register("totalAmount", { setValueAs: toNumber })}
        />
      </div>
      <Input
        label="Amount paid"
        inputMode="numeric"
        placeholder="₹0"
        error={errors.paidAmount?.message}
        {...register("paidAmount", { setValueAs: toNumber })}
      />
      <Textarea
        label="Note"
        placeholder="Anything to remember — early check-in, extra bed, allergies"
        rows={3}
        maxLength={500}
        error={errors.notes?.message}
        {...register("notes")}
      />
      {/* Consent for the after-checkout review message (docs/12 P5 Part C). Opt-IN
          by default-off: only a guest who actually agreed is ever messaged. */}
      <label className="flex items-start gap-2.5 text-[14px] leading-snug text-ink">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 accent-sage"
          {...register("feedbackOptIn")}
        />
        <span>
          Guest is happy to get a message after they check out
          <span className="mt-0.5 block text-[12px] text-ink-2">
            Used only to ask them for a review.
          </span>
        </span>
      </label>
    </div>
  );

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
      {/* Names the property this save lands on whenever there is more than one. */}
      <PropertyScopeNote propertyId={capturedPropertyId} />
      <Input
        label="Guest name"
        placeholder="Who's staying"
        autoFocus={!prefill}
        flag={flagged("guestName")}
        error={errors.guestName?.message}
        {...register("guestName")}
      />

      <Select
        label="Room"
        placeholder={availableRooms.length === 0 ? "No rooms free for these dates" : "Choose a room"}
        options={roomOptions}
        flag={flagged("roomId")}
        error={errors.roomId?.message}
        {...roomField}
        ref={(el) => {
          roomFieldRef(el);
          roomRef.current = el;
        }}
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Input
            label="Check-in"
            type="date"
            flag={flagged("checkIn")}
            error={errors.checkIn?.message}
            {...checkInField}
            ref={(el) => {
              checkInFieldRef(el);
              checkInRef.current = el;
            }}
          />
          <DateAvailabilityHint
            date={checkIn}
            blockedDates={blockedByRoom.get(roomId) ?? []}
            bookings={bookings}
            roomId={roomId}
          />
        </div>

        <div>
          <Input
            label="Check-out"
            type="date"
            min={checkIn}
            flag={flagged("checkOut")}
            error={errors.checkOut?.message}
            {...register("checkOut")}
          />
          {/* Check-out date is the range end (no night starts on check-out), so
              show availability for the LAST night of the stay: (checkOut - 1).
              Only when the range is valid — a mid-selection checkOut <= checkIn
              would point the hint at a night outside the stay. */}
          <DateAvailabilityHint
            date={rangeValid ? addDays(checkOut, -1) : ""}
            blockedDates={blockedByRoom.get(roomId) ?? []}
            bookings={bookings}
            roomId={roomId}
          />
        </div>
      </div>

      <AvailabilityLine
        roomId={roomId}
        nights={nights}
        hasConflict={hasConflict}
        blocked={roomBlocked && liveConflicts.length === 0}
        blockerName={liveConflicts[0]?.guest_name}
      />

      {/* Booking source — visible so the owner can mark where it came from
          (walk-in, phone, direct, or an OTA like Airbnb / MakeMyTrip). */}
      <Select label="Booking source" flag={flagged("source")} options={sourceOptions} {...register("source")} />

      {expandDetails ? (
        <div className="rounded-card border border-hairline bg-surface-muted/40 px-4 py-3">{extraFields}</div>
      ) : (
        <details className="rounded-card border border-hairline bg-surface-muted/40 px-4 py-3">
          <summary className="cursor-pointer select-none text-[14px] font-medium text-ink-2">
            Add phone, guests, amount or a note
          </summary>
          <div className="mt-3">{extraFields}</div>
        </details>
      )}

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

      {!online && (
        <p className="rounded-card bg-amber-tint px-3 py-2 text-[13px] leading-snug text-ink-2">
          You&apos;re offline. This booking saves on your device and syncs when you&apos;re back
          online — the double-booking check runs then.
        </p>
      )}

      <Button
        type="submit"
        fullWidth
        loading={create.isPending}
        disabled={!roomId || hasConflict || create.isPending}
      >
        {online ? submitLabel : "Save offline"}
      </Button>
    </form>
    <UpgradeModal
      open={!!upgrade}
      message={upgrade ?? ""}
      onClose={() => setUpgrade(null)}
    />
    </>
  );
}

function DateAvailabilityHint({
  date,
  blockedDates,
  bookings,
  roomId,
}: {
  date: string;
  blockedDates: readonly string[];
  bookings: readonly ActiveBooking[];
  roomId: string;
}) {
  // The hint is per picked date, treated as the night [d, d+1) against
  // EXISTING bookings/blocks for the selected room.
  if (!date || !roomId) return null;

  const nightStart = date;
  const nightEnd = addDays(date, 1);

  const blocked = isRangeBlocked(blockedDates, nightStart, nightEnd);
  const hasConflict = findConflicts(bookings, roomId, nightStart, nightEnd).length > 0;

  const available = !blocked && !hasConflict;

  return (
    <p
      className={[
        "mt-1.5 text-[12px] font-medium",
        available ? "text-sage" : "text-brick",
      ].join(" ")}
    >
      {available ? "Date is available" : "Date is unavailable"}
    </p>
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
