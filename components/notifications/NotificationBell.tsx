"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/lib/hooks/useNotifications";

/**
 * Notification bell (03-APP-FLOW NOTE) — lives in the Today top bar. A brick dot
 * appears when there are unread notifications; the count is polled every 60s (the
 * `useUnreadCount` hook owns the interval + cleanup). Tapping opens the right-side
 * drawer. Lucide bell, strokeWidth 1.75.
 *
 * The drawer is code-split (next/dynamic) and only mounted after the first open,
 * so its chunk — and the notifications query — never load on the hot Today path
 * until the owner taps the bell (02-TRD §6 lazy-load).
 */
const NotificationDrawer = dynamic(
  () => import("./NotificationDrawer").then((m) => m.NotificationDrawer),
  { ssr: false },
);

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const { data: unread = 0 } = useUnreadCount();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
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
      {opened && <NotificationDrawer open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
