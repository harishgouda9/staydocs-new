"use client";

import { useState } from "react";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/lib/hooks/useNotifications";
import { NotificationDrawer } from "./NotificationDrawer";

/**
 * Notification bell (03-APP-FLOW NOTE) — lives in the Today top bar. A brick dot
 * appears when there are unread notifications; the count is polled every 60s (the
 * `useUnreadCount` hook owns the interval + cleanup). Tapping opens the right-side
 * drawer. Lucide bell, strokeWidth 1.75.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data: unread = 0 } = useUnreadCount();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex h-10 w-10 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
      >
        <Bell size={20} strokeWidth={1.75} />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute right-2 top-2 h-2 w-2 rounded-pill bg-brick ring-2 ring-canvas"
          />
        )}
      </button>
      <NotificationDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
