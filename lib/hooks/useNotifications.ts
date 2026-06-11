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

export const notificationKeys = {
  all: ["notifications"] as const,
  unread: ["notifications", "unread"] as const,
  list: ["notifications", "list"] as const,
};

/** Unread count for the bell dot. Polls every 60s (03-APP-FLOW NOTE). */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: getUnreadCount,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

/** Recent notifications for the drawer (newest first). */
export function useNotificationsList(enabled: boolean) {
  return useQuery<NotificationRow[]>({
    queryKey: notificationKeys.list,
    queryFn: () => getRecent(30),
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
