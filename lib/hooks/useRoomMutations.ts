"use client";

/**
 * Room create/edit for Settings → Rooms. Demo mode writes to the localStorage
 * demo store; account mode goes through the conflict-free server action. On
 * success the shared bookings caches refresh — rooms ride along in
 * `BookingsData`, so Today, Quick Add, and the calendars all see the change.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createRoom, updateRoom } from "@/lib/actions/rooms";
import { demoAddRoom, demoUpdateRoom } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/demo-mode";
import { unwrapRoomResult, type RoomInput, type RoomRow } from "@/lib/bookings";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { bookingKeys } from "./keys";

export function useCreateRoom() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();
  return useMutation<RoomRow, Error, RoomInput>({
    mutationFn: async (input) =>
      unwrapRoomResult(
        isDemoMode() ? demoAddRoom(input) : await createRoom(propertyId as string, input),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    },
  });
}

export function useUpdateRoom() {
  const queryClient = useQueryClient();
  const propertyId = useActivePropertyId();
  return useMutation<RoomRow, Error, RoomInput & { id: string }>({
    mutationFn: async (input) =>
      unwrapRoomResult(
        isDemoMode() ? demoUpdateRoom(input) : await updateRoom(propertyId as string, input),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bookingKeys.activeAll });
      queryClient.invalidateQueries({ queryKey: bookingKeys.listsAll });
    },
  });
}
