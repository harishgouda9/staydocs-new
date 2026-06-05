"use client";

/**
 * Optimistic create / cancel mutations (02-TRD §3 optimistic rule, §6). On save
 * the booking appears immediately; if Layer 2/3 (or the demo store) rejects it,
 * the optimistic row is rolled back and the conflict surfaces — never a phantom
 * booking. Demo mode runs entirely against sessionStorage and never hits the
 * network (02-TRD §7).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelBooking, createBooking } from "@/lib/actions/bookings";
import { demoCancel, demoCreate } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/demo-mode";
import {
  unwrapBookingResult,
  type ActiveBooking,
  type BookingInput,
  type BookingsData,
} from "@/lib/bookings";
import { bookingKeys } from "./keys";
import { addOptimistic, makeOptimisticBooking, removeBooking } from "./optimistic";

interface MutationContext {
  previous?: BookingsData;
}

/** Create a booking, optimistically. Throws BookingConflictError on a block. */
export function useCreateBooking() {
  const queryClient = useQueryClient();

  return useMutation<ActiveBooking, Error, BookingInput, MutationContext>({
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
    },
  });
}

/** Cancel a booking, optimistically removing it from the active list. */
export function useCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation<ActiveBooking, Error, string, MutationContext>({
    mutationFn: async (id) => {
      const result = isDemoMode() ? demoCancel(id) : await cancelBooking(id);
      return unwrapBookingResult(result);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.active });
      const previous = queryClient.getQueryData<BookingsData>(bookingKeys.active);
      if (previous) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active, removeBooking(previous, id));
      }
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(bookingKeys.active, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.active });
    },
  });
}
