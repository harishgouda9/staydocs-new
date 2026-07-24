"use client";

/**
 * Optimistic block/unblock + price-override mutation (03-APP-FLOW C2). The
 * calendar updates the instant the owner taps; if the server (or demo store)
 * rejects, the override rolls back. Demo mode runs entirely against
 * sessionStorage and never hits the network (02-TRD §7). Writes the SAME
 * `bookingKeys.active` cache so a fresh block immediately makes the room
 * unavailable in Quick Add.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setDayOverrides } from "@/lib/actions/overrides";
import { demoSetOverrides } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/demo-mode";
import { AppError } from "@/lib/errors";
import type { BookingsData, OverrideInput } from "@/lib/bookings";
import { enqueue } from "@/lib/offline/outbox";
import { isOffline } from "@/lib/offline/online";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { bookingKeys } from "./keys";
import { applyOverrideOptimistic, cryptoId } from "./optimistic";

interface MutationContext {
  previous?: BookingsData;
}

/** Block/unblock or price the calendar selection, optimistically. */
export function useSetDayOverride() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();

  return useMutation<void, Error, OverrideInput, MutationContext>({
    mutationFn: async (input) => {
      // Offline (F8): queue the block/price change and keep the optimistic patch.
      if (!isDemoMode() && isOffline()) {
        await enqueue(cryptoId(), { kind: "block", input });
        return;
      }
      const result = isDemoMode() ? demoSetOverrides(input) : await setDayOverrides(input);
      if (!result.ok) throw new AppError(result.kind, result.friendly);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: bookingKeys.activeAll });
      const previous = queryClient.getQueryData<BookingsData>(bookingKeys.active(propertyId));
      if (previous) {
        queryClient.setQueryData<BookingsData>(bookingKeys.active(propertyId), applyOverrideOptimistic(previous, input));
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(bookingKeys.active(propertyId), context.previous);
      }
    },
    onSettled: () => {
      if (isOffline()) return; // reconcile on reconnect (offline queries are paused)
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
    },
  });
}
