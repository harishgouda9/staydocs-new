"use client";

import { useEffect } from "react";
import { BellOff, X } from "lucide-react";
import {
  groupNotifications,
  type GroupedNotifications,
  type NotificationRow as Row,
} from "@/lib/notifications";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsList,
} from "@/lib/hooks/useNotifications";
import { NotificationRowItem } from "./NotificationRow";
import { cn } from "@/lib/utils";

/**
 * Notifications drawer (03-APP-FLOW NOTE). Same structure as the bottom Sheet
 * (fixed inset-0, ink/40 overlay, Escape + overlay close, body-scroll lock) but
 * the panel is right-anchored and slides in with translate-x. Rows are grouped
 * Today / Yesterday / This week / Earlier. A "Mark all read" action sits in the
 * header; the empty state is a calm "You're all caught up" (no emoji).
 */
const SECTIONS: { key: keyof GroupedNotifications; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "thisWeek", label: "This week" },
  { key: "earlier", label: "Earlier" },
];

export function NotificationDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const list = useNotificationsList(open);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const rows = list.data ?? [];
  const grouped = groupNotifications(rows);
  const hasUnread = rows.some((r) => !r.read);

  return (
    <div
      aria-hidden={!open}
      className={cn(
        "fixed inset-0 z-50 transition-opacity duration-200",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        className={cn(
          "absolute inset-y-0 right-0 flex w-full max-w-[400px] flex-col bg-surface shadow-[-8px_0_40px_rgba(31,29,27,0.18)]",
          "transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 className="text-[17px] font-semibold text-ink">Notifications</h2>
          <div className="flex items-center gap-1">
            {hasUnread && (
              <button
                type="button"
                onClick={() => markAll.mutate()}
                className="rounded-pill px-2.5 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-surface-muted"
              >
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {list.isLoading ? (
            <DrawerSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="space-y-5">
              {SECTIONS.map(({ key, label }) =>
                grouped[key].length === 0 ? null : (
                  <section key={key}>
                    <h3 className="mb-2 text-[12px] font-medium uppercase tracking-widest text-ink-3">
                      {label}
                    </h3>
                    <ul className="space-y-2">
                      {grouped[key].map((row) => (
                        <li key={row.id}>
                          <NotificationRowItem
                            row={row}
                            onTap={(id) => {
                              if (!row.read) markRead.mutate(id);
                            }}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                ),
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <BellOff size={26} strokeWidth={1.75} className="text-ink-3" />
      <p className="mt-3 text-[15px] font-medium text-ink">You&apos;re all caught up</p>
      <p className="mt-1 text-[13px] text-ink-2">New bookings, payments and alerts will show up here.</p>
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-[64px] animate-pulse rounded-card bg-surface-muted" />
      ))}
    </div>
  );
}

// Re-export the leaf row type so consumers don't reach into the leaf module.
export type { Row as NotificationDrawerRow };
