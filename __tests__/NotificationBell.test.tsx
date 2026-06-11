import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// Drive the bell's unread count without a live cache. The hoisted holder lets each
// test set the count before rendering; the drawer's hooks are stubbed so no
// QueryClientProvider (or network) is needed just to render the bell.
const hoisted = vi.hoisted(() => ({ unread: 0 }));
vi.mock("@/lib/hooks/useNotifications", () => ({
  useUnreadCount: () => ({ data: hoisted.unread }),
  useNotificationsList: () => ({ data: [], isLoading: false }),
  useMarkNotificationRead: () => ({ mutate: vi.fn() }),
  useMarkAllNotificationsRead: () => ({ mutate: vi.fn() }),
  notificationKeys: { all: ["notifications"], unread: ["notifications", "unread"], list: ["notifications", "list"] },
}));

import { NotificationBell } from "@/components/notifications/NotificationBell";

beforeEach(() => {
  hoisted.unread = 0;
});
afterEach(cleanup);

describe("NotificationBell — brick unread dot", () => {
  it("shows the dot and an unread accessible name when count > 0", () => {
    hoisted.unread = 3;
    const { container } = render(<NotificationBell />);
    expect(screen.getByRole("button", { name: /notifications, 3 unread/i })).toBeInTheDocument();
    expect(container.querySelector(".bg-brick")).toBeTruthy();
  });

  it("shows no dot and a plain label when count is 0", () => {
    hoisted.unread = 0;
    const { container } = render(<NotificationBell />);
    const bell = screen.getByRole("button", { name: /^notifications$/i });
    expect(bell).toBeInTheDocument();
    expect(container.querySelector(".bg-brick")).toBeNull();
  });
});
