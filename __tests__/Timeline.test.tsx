import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { Timeline } from "@/components/calendar/Timeline";
import { TimelineGrid } from "@/components/calendar/TimelineGrid";
import { CalendarScreen } from "@/components/calendar/CalendarScreen";
import { useSyncConflicts } from "@/lib/hooks/useSyncConflicts";
import { demoLoad, resetDemoStore } from "@/lib/demo-store";
import type { RoomRow } from "@/lib/bookings";
import { addDays, todayIST } from "@/lib/utils";

// next/link + UpgradeModal reach the app router — stub it so they render unmounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/calendar",
}));

// Conflicts come from a network table; mock the hook so a test can inject one.
vi.mock("@/lib/hooks/useSyncConflicts", () => ({ useSyncConflicts: vi.fn(() => ({ data: [] })) }));

const today = todayIST();

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>{ui}</ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

function waitForCell(container: HTMLElement, room: string, date: string): Promise<HTMLElement> {
  return waitFor(() => {
    const el = container.querySelector(`[data-room="${room}"][data-date="${date}"]`);
    if (!el) throw new Error(`cell ${room}/${date} not ready`);
    return el as HTMLElement;
  });
}

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
  // This env's `localStorage` global is a partial node shim (no get/setItem), so
  // install a fresh in-memory Storage per test — the persisted view round-trips
  // exactly as it does in a browser.
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  });
  vi.mocked(useSyncConflicts).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useSyncConflicts>);
});

describe("CalendarScreen — view toggle", () => {
  it("switches between by-room and timeline and persists the choice across a reload", async () => {
    const { unmount } = renderWithClient(<CalendarScreen />);

    // Default is the by-room (vertical) view.
    expect(screen.getByRole("tab", { name: "By room" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Sea View")).toBeInTheDocument();

    // Switch to the timeline and confirm it persisted.
    fireEvent.click(screen.getByRole("tab", { name: "Timeline" }));
    expect(await screen.findByRole("grid", { name: "All rooms timeline" })).toBeInTheDocument();
    expect(localStorage.getItem("sd_calendar_view")).toBe("timeline");

    // A fresh mount reads localStorage and opens straight into the timeline.
    unmount();
    renderWithClient(<CalendarScreen />);
    expect(await screen.findByRole("grid", { name: "All rooms timeline" })).toBeInTheDocument();
  });
});

describe("Timeline — bars", () => {
  it("renders a booking bar in the correct column and links it to the detail", async () => {
    const anita = demoLoad().bookings.find((b) => b.guest_name === "Anita Desai")!;
    renderWithClient(<Timeline />);

    const bar = await screen.findByRole("link", { name: /anita desai/i });
    expect(bar).toHaveAttribute("href", `/bookings/${anita.id}`);
    // check-in is today−1; the axis starts today−7, so the bar sits at column 6.
    expect(bar).toHaveAttribute("data-col", "6");
  });
});

describe("Timeline — book from an empty row", () => {
  it("drag-selecting free dates opens the ActionPanel and books that room", async () => {
    const user = userEvent.setup();
    const { container } = renderWithClient(<Timeline />);

    const start = addDays(today, 25);
    const mid = addDays(today, 26);
    const checkOut = addDays(today, 27);

    const startCell = await waitForCell(container, "demo-room-sea", start);
    const midCell = await waitForCell(container, "demo-room-sea", mid);
    fireEvent.pointerDown(startCell);
    fireEvent.pointerEnter(midCell);
    fireEvent.pointerUp(midCell);

    fireEvent.click(await screen.findByRole("button", { name: "Book these dates" }));
    const dialog = await screen.findByRole("dialog", { name: "Book these dates" });
    await user.type(await within(dialog).findByLabelText("Guest name"), "Timeline Guest");
    await user.click(within(dialog).getByRole("button", { name: "Book these dates" }));

    await waitFor(() => {
      expect(
        demoLoad().bookings.some(
          (b) => b.room_id === "demo-room-sea" && b.check_in === start && b.check_out === checkOut,
        ),
      ).toBe(true);
    });
  });
});

describe("Timeline — today line + button", () => {
  it("shows the today line and the Today button brings it back after scrolling away", async () => {
    renderWithClient(<Timeline />);
    expect(await screen.findByTestId("timeline-today-line")).toBeInTheDocument();

    const grid = screen.getByRole("grid", { name: "All rooms timeline" });
    grid.scrollLeft = 3000;
    fireEvent.scroll(grid);
    await waitFor(() => expect(screen.queryByTestId("timeline-today-line")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(await screen.findByTestId("timeline-today-line")).toBeInTheDocument();
  });
});

describe("Timeline — sync conflict", () => {
  it("marks an open OTA conflict with a red marker linking to the resolve flow", async () => {
    vi.mocked(useSyncConflicts).mockReturnValue({
      data: [
        {
          id: "c1",
          room_id: "demo-room-sea",
          incoming_check_in: addDays(today, 3),
          incoming_check_out: addDays(today, 5),
        },
      ],
    } as ReturnType<typeof useSyncConflicts>);

    renderWithClient(<Timeline />);
    const marker = await screen.findByTestId("timeline-conflict");
    expect(marker).toHaveAttribute("href", "/settings/channels");
  });
});

describe("TimelineGrid — virtualization", () => {
  it("renders only a bounded window for a 25-room × 60-day property", () => {
    const rooms: RoomRow[] = Array.from({ length: 25 }, (_, i) => ({
      id: `room-${i + 1}`,
      name: `Room ${i + 1}`,
      capacity: 2,
      default_price: 1000,
    }));

    const { container } = render(
      <TimelineGrid
        rooms={rooms}
        buckets={new Map()}
        conflicts={[]}
        today={today}
        selectionRoom={null}
        selection={new Set()}
        isSelectableCell={() => true}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onTrackPointerMove={() => {}}
      />,
    );

    // Row virtualization: far fewer than 25 rooms mount, and the last is absent.
    const rows = container.querySelectorAll("[data-room-row]");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(25);
    expect(screen.queryByText("Room 25")).toBeNull();

    // Column virtualization: the first row mounts far fewer than the 66 axis days.
    const firstRowCells = rows[0].querySelectorAll("[data-date]");
    expect(firstRowCells.length).toBeGreaterThan(0);
    expect(firstRowCells.length).toBeLessThan(50);
  });
});
