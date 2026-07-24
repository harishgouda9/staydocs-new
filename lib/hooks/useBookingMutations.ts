"use client";

/**
 * Optimistic booking mutations — create, update, mark-paid, cancel.
 * On save the change appears immediately; if Layer 2/3 (or the demo store)
 * rejects it, the optimistic patch is rolled back. Demo mode runs entirely
 * against sessionStorage and never hits the network (02-TRD §7).
 *
 * Two caches are kept in sync:
 *   bookingKeys.active  — Today + conflict engine (current, non-cancelled)
 *   bookingKeys.lists   — B1 list + B2 detail (all statuses, all dates)
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  cancelBooking,
  createBooking,
  markBalancePaid,
  updateBooking,
} from "@/lib/actions/bookings";
import {
  demoCancel,
  demoCreate,
  demoMarkPaid,
  demoUpdate,
} from "@/lib/demo-store";
import { isDemoMode } from "@/lib/demo-mode";
import {
  unwrapBookingResult,
  type ActiveBooking,
  type BookingInput,
  type BookingsData,
  type UpdateBookingInput,
} from "@/lib/bookings";
import type { AllBookingsData } from "@/lib/hooks/useAllBookings";
import { enqueue } from "@/lib/offline/outbox";
import { isOffline } from "@/lib/offline/online";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { bookingKeys } from "./keys";
import { addOptimistic, makeOptimisticBooking, removeBooking } from "./optimistic";

// ── Create ──────────────────────────────────────────────────────────────────

interface CreateContext {
  previous?: BookingsData;
}

/** Create a booking optimistically. Throws BookingConflictError on a block. */
export function useCreateBooking() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();

  return useMutation<ActiveBooking, Error, BookingInput, CreateContext>({
    mutationFn: async (input) => {
      // Offline (F8): don't call the server — enqueue for replay and keep the
      // optimistic row marked "saved offline". The instant double-booking check
      // is online; offline saves are provisional until they sync (02-TRD §6B).
      if (!isDemoMode() && isOffline()) {
        await enqueue(input.clientId ?? "", { kind: "create", input });
        const rooms = queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId))?.rooms ?? [];
        return makeOptimisticBooking(input, rooms, { pendingSync: true });
      }
      const result = isDemoMode() ? demoCreate(input) : await createBooking(input);
      return unwrapBookingResult(result);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.activeAll });
      const previous = queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId));
      if (previous) {
        const optimistic = makeOptimisticBooking(input, previous.rooms, { pendingSync: isOffline() });
        queryClient.setQueryData<BookingsData>(bookingKeys.active(propertyId), addOptimistic(previous, optimistic));
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(bookingKeys.active(propertyId), context.previous);
      }
    },
    onSettled: () => {
      // Offline, queries are paused and the optimistic/persisted row is the source
      // of truth — invalidating would strand a paused refetch that resumes (and
      // could drop the pending row) before replay runs. Reconcile on reconnect.
      if (isOffline()) return;
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    },
  });
}

// ── Update (edit) ────────────────────────────────────────────────────────────

interface UpdateContext {
  previousActive?: BookingsData;
  previousLists?: AllBookingsData;
}

/** Edit a booking, optimistically patching both caches. Throws BookingConflictError on a block. */
export function useUpdateBooking() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();

  return useMutation<ActiveBooking, Error, UpdateBookingInput, UpdateContext>({
    mutationFn: async (input) => {
      if (!isDemoMode() && isOffline()) {
        await enqueue(input.clientId ?? input.id, { kind: "update", input });
        const patched =
          queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId))?.bookings.find((b) => b.id === input.id) ??
          queryClient.getQueryData<AllBookingsData>(bookingKeys.lists(propertyId))?.bookings.find((b) => b.id === input.id);
        if (patched) return patched;
      }
      const result = isDemoMode() ? demoUpdate(input) : await updateBooking(input);
      return unwrapBookingResult(result);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.activeAll });
      await queryClient.cancelQueries({ queryKey: bookingKeys.listsAll });

      const previousActive = queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId));
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists(propertyId));

      const offline = isOffline();
      const roomsForPatch = previousActive?.rooms ?? previousLists?.rooms ?? [];
      const patch = (b: ActiveBooking): ActiveBooking => {
        if (b.id !== input.id) return b;
        const room = roomsForPatch.find((r) => r.id === input.roomId);
        return {
          ...b,
          room_id: input.roomId,
          room_name: room?.name ?? b.room_name,
          guest_name: input.guestName,
          guest_phone: input.guestPhone || null,
          total_guests: input.totalGuests ?? null,
          check_in: input.checkIn,
          check_out: input.checkOut,
          total_amount: input.totalAmount ?? null,
          paid_amount: input.paidAmount ?? null,
          source: input.source,
          notes: input.notes?.trim() || null,
          _pending: !offline,
          _pendingSync: offline || undefined,
        };
      };

      if (previousActive) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active(propertyId), {
          ...previousActive,
          bookings: previousActive.bookings.map(patch),
        });
      }
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists(propertyId), {
          ...previousLists,
          bookings: previousLists.bookings.map(patch),
        });
      }
      return { previousActive, previousLists };
    },
    onError: (_error, _input, context) => {
      if (context?.previousActive) queryClient.setQueryData(bookingKeys.active(propertyId), context.previousActive);
      if (context?.previousLists) queryClient.setQueryData(bookingKeys.lists(propertyId), context.previousLists);
    },
    onSettled: () => {
      if (isOffline()) return;
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    },
  });
}

// ── Mark paid ────────────────────────────────────────────────────────────────

interface MarkPaidContext {
  previousLists?: AllBookingsData;
}

/** Optimistically mark the balance paid (total_amount → paid_amount). */
export function useMarkPaid() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();

  return useMutation<ActiveBooking, Error, string, MarkPaidContext>({
    mutationFn: async (id) => {
      if (!isDemoMode() && isOffline()) {
        await enqueue(id, { kind: "markPaid", id, propertyId: propertyId as string });
        const patched = queryClient
          .getQueryData<AllBookingsData>(bookingKeys.lists(propertyId))
          ?.bookings.find((b) => b.id === id);
        if (patched) return patched;
      }
      const result = isDemoMode() ? demoMarkPaid(id) : await markBalancePaid(propertyId as string, id);
      return unwrapBookingResult(result);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.listsAll });
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists(propertyId));
      const offline = isOffline();
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists(propertyId), {
          ...previousLists,
          bookings: previousLists.bookings.map((b) =>
            b.id === id && b.total_amount != null
              ? { ...b, paid_amount: b.total_amount, _pendingSync: offline || undefined }
              : b,
          ),
        });
      }
      return { previousLists };
    },
    onError: (_error, _id, context) => {
      if (context?.previousLists) {
        queryClient.setQueryData(bookingKeys.lists(propertyId), context.previousLists);
      }
    },
    onSettled: () => {
      if (isOffline()) return;
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
    },
  });
}

// ── Cancel ────────────────────────────────────────────────────────────────────

interface CancelContext {
  previousActive?: BookingsData;
  previousLists?: AllBookingsData;
}

/**
 * Cancel a booking (status change, never a delete — F1). Optimistically removes
 * it from the active cache and marks it cancelled in the lists cache so B2 shows
 * the updated status immediately.
 */
export function useCancelBooking() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();

  return useMutation<ActiveBooking, Error, string, CancelContext>({
    mutationFn: async (id) => {
      if (!isDemoMode() && isOffline()) {
        await enqueue(id, { kind: "cancel", id, propertyId: propertyId as string });
        const cancelled = queryClient
          .getQueryData<AllBookingsData>(bookingKeys.lists(propertyId))
          ?.bookings.find((b) => b.id === id);
        if (cancelled) return cancelled;
      }
      const result = isDemoMode() ? demoCancel(id) : await cancelBooking(propertyId as string, id);
      return unwrapBookingResult(result);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.activeAll });
      await queryClient.cancelQueries({ queryKey: bookingKeys.listsAll });

      const previousActive = queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId));
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists(propertyId));
      const offline = isOffline();

      if (previousActive) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active(propertyId), removeBooking(previousActive, id));
      }
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists(propertyId), {
          ...previousLists,
          bookings: previousLists.bookings.map((b) =>
            b.id === id ? { ...b, status: "cancelled" as const, _pendingSync: offline || undefined } : b,
          ),
        });
      }
      return { previousActive, previousLists };
    },
    onError: (_error, _id, context) => {
      if (context?.previousActive) queryClient.setQueryData(bookingKeys.active(propertyId), context.previousActive);
      if (context?.previousLists) queryClient.setQueryData(bookingKeys.lists(propertyId), context.previousLists);
    },
    onSettled: () => {
      if (isOffline()) return;
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    },
  });
}
