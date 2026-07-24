"use client";

/**
 * Notification data hooks (03-APP-FLOW NOTE). The bell polls the unread count
 * every 60s; the drawer loads the recent list. Both are demo-aware through the
 * `lib/notifications` reads (demo hits sessionStorage, never Supabase). Marking
 * read invalidates both caches so the dot + list update together.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getRecent,
  getUnreadCount,
  markAllAsRead,
  markAsRead,
  type NotificationRow,
} from "@/lib/notifications";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { notificationKeys } from "./keys";

export { notificationKeys } from "./keys";

/**
 * Unread count for the bell dot. Polls every 60s (03-APP-FLOW NOTE). Scoped to the
 * active property (docs/12 P3): rows carrying another property's id are excluded,
 * while account-level rows (no property) count for every property.
 */
export function useUnreadCount() {
  const propertyId = useActivePropertyId();
  return useQuery({
    queryKey: notificationKeys.unread(propertyId),
    queryFn: () => getUnreadCount(propertyId),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

/** Recent notifications for the drawer (newest first), scoped to the property. */
export function useNotificationsList(enabled: boolean) {
  const propertyId = useActivePropertyId();
  return useQuery<NotificationRow[]>({
    queryKey: notificationKeys.list(propertyId),
    queryFn: () => getRecent(30, propertyId),
    enabled,
  });
}

/** Mark one notification read, then refresh the dot + list. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

/** Mark every notification read, then refresh the dot + list. */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
