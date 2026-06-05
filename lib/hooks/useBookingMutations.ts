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
import { bookingKeys } from "./keys";
import { addOptimistic, makeOptimisticBooking, removeBooking } from "./optimistic";

// ── Create ──────────────────────────────────────────────────────────────────

interface CreateContext {
  previous?: BookingsData;
}

/** Create a booking optimistically. Throws BookingConflictError on a block. */
export function useCreateBooking() {
  const queryClient = useQueryClient();

  return useMutation<ActiveBooking, Error, BookingInput, CreateContext>({
    mutationFn: async (input) => {
      const result = isDemoMode() ? demoCreate(input) : await createBooking(input);
      return unwrapBookingResult(result);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.active });
      const previous = queryClient.getQueryData<BookingsData>(bookingKeys.active);
      if (previous) {
        const optimistic = makeOptimisticBooking(input, previous.rooms);
        queryClient.setQueryData<BookingsData>(bookingKeys.active, addOptimistic(previous, optimistic));
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(bookingKeys.active, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.active });
      queryClient.invalidateQueries({ queryKey: bookingKeys.lists });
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

  return useMutation<ActiveBooking, Error, UpdateBookingInput, UpdateContext>({
    mutationFn: async (input) => {
      const result = isDemoMode() ? demoUpdate(input) : await updateBooking(input);
      return unwrapBookingResult(result);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.active });
      await queryClient.cancelQueries({ queryKey: bookingKeys.lists });

      const previousActive = queryClient.getQueryData<BookingsData>(bookingKeys.active);
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists);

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
          _pending: true,
        };
      };

      if (previousActive) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active, {
          ...previousActive,
          bookings: previousActive.bookings.map(patch),
        });
      }
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists, {
          ...previousLists,
          bookings: previousLists.bookings.map(patch),
        });
      }
      return { previousActive, previousLists };
    },
    onError: (_error, _input, context) => {
      if (context?.previousActive) queryClient.setQueryData(bookingKeys.active, context.previousActive);
      if (context?.previousLists) queryClient.setQueryData(bookingKeys.lists, context.previousLists);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.active });
      queryClient.invalidateQueries({ queryKey: bookingKeys.lists });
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

  return useMutation<ActiveBooking, Error, string, MarkPaidContext>({
    mutationFn: async (id) => {
      const result = isDemoMode() ? demoMarkPaid(id) : await markBalancePaid(id);
      return unwrapBookingResult(result);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.lists });
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists);
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists, {
          ...previousLists,
          bookings: previousLists.bookings.map((b) =>
            b.id === id && b.total_amount != null
              ? { ...b, paid_amount: b.total_amount }
              : b,
          ),
        });
      }
      return { previousLists };
    },
    onError: (_error, _id, context) => {
      if (context?.previousLists) {
        queryClient.setQueryData(bookingKeys.lists, context.previousLists);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.lists });
      queryClient.invalidateQueries({ queryKey: bookingKeys.active });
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

  return useMutation<ActiveBooking, Error, string, CancelContext>({
    mutationFn: async (id) => {
      const result = isDemoMode() ? demoCancel(id) : await cancelBooking(id);
      return unwrapBookingResult(result);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.active });
      await queryClient.cancelQueries({ queryKey: bookingKeys.lists });

      const previousActive = queryClient.getQueryData<BookingsData>(bookingKeys.active);
      const previousLists = queryClient.getQueryData<AllBookingsData>(bookingKeys.lists);

      if (previousActive) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active, removeBooking(previousActive, id));
      }
      if (previousLists) {
        queryClient.setQueryData<AllBookingsData>(bookingKeys.lists, {
          ...previousLists,
          bookings: previousLists.bookings.map((b) =>
            b.id === id ? { ...b, status: "cancelled" as const } : b,
          ),
        });
      }
      return { previousActive, previousLists };
    },
    onError: (_error, _id, context) => {
      if (context?.previousActive) queryClient.setQueryData(bookingKeys.active, context.previousActive);
      if (context?.previousLists) queryClient.setQueryData(bookingKeys.lists, context.previousLists);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.active });
      queryClient.invalidateQueries({ queryKey: bookingKeys.lists });
    },
  });
}
