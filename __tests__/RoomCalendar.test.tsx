import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { RoomCalendar } from "@/components/calendar/RoomCalendar";
import { demoLoad, demoSetOverrides, resetDemoStore } from "@/lib/demo-store";
import { addDays, formatDateIN, todayIST } from "@/lib/utils";

// The booking form pulls in UpgradeModal, which reads useRouter — stub the app
// router so the form renders without a mounted Next router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/calendar/demo-room-sea",
}));

/**
 * C2 set-based selection + ActionPanel (Phase 4A). Demo mode → the calendar reads
 * the sessionStorage demo store and never hits the network, so blocks/notes/prices
 * and a booking all round-trip through the same demo paths the real app uses.
 */
function renderCalendar(roomId = "demo-room-sea") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>
        <RoomCalendar roomId={roomId} />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

function cellOf(container: HTMLElement, date: string): Promise<HTMLElement> {
  return waitFor(() => {
    const el = container.querySelector(`[data-date="${date}"]`);
    if (!el) throw new Error(`cell ${date} not ready`);
    return el as HTMLElement;
  });
}

/** A pointer drag from one cell to another (datesInRange fills any gap). */
function drag(start: HTMLElement, end: HTMLElement) {
  fireEvent.pointerDown(start);
  fireEvent.pointerEnter(end);
  fireEvent.pointerUp(end);
}

/** A tap toggles a single date in/out of the set. */
function tap(el: HTMLElement) {
  fireEvent.pointerDown(el);
  fireEvent.pointerUp(el);
}

const today = todayIST();

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
});

describe("RoomCalendar — selection pill", () => {
  it("a single tap selects one night (contiguous → range shown)", async () => {
    const { container } = renderCalendar();
    const d = addDays(today, 15);
    tap(await cellOf(container, d));

    expect(await screen.findByText("1 night")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book these dates" })).toBeEnabled();
  });

  it("dragging across three dates selects a 3-night range with an en-dash range label", async () => {
    const { container } = renderCalendar();
    const start = addDays(today, 20);
    const end = addDays(today, 22);
    drag(await cellOf(container, start), await cellOf(container, end));

    expect(await screen.findByText("3 nights")).toBeInTheDocument();
    const range = `${formatDateIN(start)} – ${formatDateIN(addDays(today, 23))}`;
    expect(range).toContain("–"); // en-dash, check-in → check-out
    expect(screen.getByText(range)).toBeInTheDocument();
  });
});

describe("RoomCalendar — Book these dates", () => {
  it("opens the booking form prefilled with the room and the half-open date range", async () => {
    const { container } = renderCalendar();
    const start = addDays(today, 20);
    const end = addDays(today, 22);
    drag(await cellOf(container, start), await cellOf(container, end));

    fireEvent.click(screen.getByRole("button", { name: "Book these dates" }));

    // The form's availability line is driven by the prefilled room + dates: a
    // room IS chosen (not "Pick a room…") and check_in→check_out spans 3 nights
    // (20th → 23rd, half-open). That proves room + check_in/check_out prefill.
    const dialog = await screen.findByRole("dialog", { name: "Book these dates" });
    await waitFor(() =>
      expect(
        within(dialog).getByText((t) => t.includes("Available") && t.includes("3 nights")),
      ).toBeInTheDocument(),
    );
  });

  it("is disabled when the selection includes a blocked night", async () => {
    demoSetOverrides({ propertyId: "p1", roomId: "demo-room-sea", dates: [addDays(today, 21)], isBlocked: true });
    const { container } = renderCalendar();
    drag(await cellOf(container, addDays(today, 20)), await cellOf(container, addDays(today, 22)));

    expect(await screen.findByText("3 nights")).toBeInTheDocument(); // contiguous…
    expect(screen.getByRole("button", { name: "Book these dates" })).toBeDisabled(); // …but not free
    expect(
      screen.getByText("Pick one continuous stretch of free nights to book."),
    ).toBeInTheDocument();
  });

  it("creates a booking from a contiguous selection and marks those cells booked", async () => {
    const user = userEvent.setup();
    const { container } = renderCalendar();
    const start = addDays(today, 25);
    const checkOut = addDays(today, 27);
    drag(await cellOf(container, start), await cellOf(container, addDays(today, 26)));

    fireEvent.click(screen.getByRole("button", { name: "Book these dates" }));
    const dialog = await screen.findByRole("dialog", { name: "Book these dates" });

    // Room + dates come from the prefill (verified above); the owner only adds a
    // guest name. userEvent fires real input events so RHF picks up the value.
    await user.type(await within(dialog).findByLabelText("Guest name"), "Test Guest");
    await user.click(within(dialog).getByRole("button", { name: "Book these dates" }));

    await waitFor(() => {
      const c = container.querySelector(`[data-date="${start}"]`);
      expect(c?.getAttribute("data-state")).toBe("upcoming-booked");
    });
    expect(
      demoLoad().bookings.some(
        (b) => b.room_id === "demo-room-sea" && b.check_in === start && b.check_out === checkOut,
      ),
    ).toBe(true);
  });
});

describe("RoomCalendar — scattered selection (non-adjacent)", () => {
  it("tapping three non-adjacent dates selects all three, disables Book, and blocks all three", async () => {
    const { container } = renderCalendar();
    const d1 = addDays(today, 20);
    const d2 = addDays(today, 23);
    const d3 = addDays(today, 26);
    tap(await cellOf(container, d1));
    tap(await cellOf(container, d2));
    tap(await cellOf(container, d3));

    expect(await screen.findByText("3 nights selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book these dates" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Block these dates" }));
    await waitFor(() => {
      const blocked = demoLoad()
        .overrides.filter((o) => o.room_id === "demo-room-sea" && o.is_blocked)
        .map((o) => o.date)
        .sort();
      expect(blocked).toEqual([d1, d2, d3]);
    });
  });
});

describe("RoomCalendar — a scroll-cancelled tap doesn't scramble the selection", () => {
  it("aborts a pointercancel gesture and still accumulates later taps", async () => {
    const { container } = renderCalendar();
    const d1 = addDays(today, 20);
    const d2 = addDays(today, 23);
    const far = addDays(today, 28);
    const d3 = addDays(today, 26);

    tap(await cellOf(container, d1));
    expect(await screen.findByText("1 night")).toBeInTheDocument();

    // Begin a gesture on d2, then the browser commits to a vertical scroll and
    // fires pointercancel instead of pointerup (the real-device path the other
    // tests never exercise).
    fireEvent.pointerDown(await cellOf(container, d2));
    fireEvent.pointerCancel(window);

    // With the old bug draggingRef stayed stuck true, so this stray enter would
    // extend a range; with the fix it is a no-op.
    fireEvent.pointerEnter(await cellOf(container, far));

    // Selection reverted to just d1 — the cancelled gesture left nothing behind.
    expect(await screen.findByText("1 night")).toBeInTheDocument();

    // And a fresh tap still accumulates (the gesture state was reset, not stuck).
    tap(await cellOf(container, d3));
    expect(await screen.findByText("2 nights selected")).toBeInTheDocument();
  });
});

describe("RoomCalendar — the action bar stays out of the calendar's way", () => {
  it("does not cover the grid with a backdrop, so more dates can be added after it opens", async () => {
    const { container } = renderCalendar();
    const d1 = addDays(today, 20);
    const d2 = addDays(today, 24);

    tap(await cellOf(container, d1));

    // The bar is open and bottom-anchored…
    const bar = screen.getByRole("dialog", { name: "Edit dates" });
    expect(bar.className).toContain("bottom-0");
    // …but there is NO full-screen dimming backdrop intercepting calendar taps
    // (that backdrop used to clear the selection on the next tap).
    expect(container.querySelector('[class*="bg-ink/40"]')).toBeNull();

    // So tapping another (non-adjacent) date adds it rather than clearing.
    tap(await cellOf(container, d2));
    expect(await screen.findByText("2 nights selected")).toBeInTheDocument();
  });
});

describe("RoomCalendar — guest day card", () => {
  it("tapping a booked date opens the guest card with the guest and their note", async () => {
    // Today is a booked night for Sea View (Anita Desai, in-house) with a seeded note.
    const { container } = renderCalendar();
    fireEvent.click(await cellOf(container, today));

    const card = await screen.findByRole("dialog", { name: /guest details/i });
    expect(within(card).getByText("Anita Desai")).toBeInTheDocument();
    expect(within(card).getByText(/anniversary stay/i)).toBeInTheDocument();
    // The source is named in words, not just a coloured dot.
    expect(within(card).getByText("Direct")).toBeInTheDocument();
  });

  it("a free date still opens the edit panel, not the guest card", async () => {
    const { container } = renderCalendar();
    tap(await cellOf(container, addDays(today, 15)));

    expect(await screen.findByRole("dialog", { name: "Edit dates" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /guest details/i })).toBeNull();
  });
});

describe("RoomCalendar — note + price + clear", () => {
  it("adds a note to a date — it persists and the cell shows the note dot", async () => {
    const { container } = renderCalendar();
    const d = addDays(today, 20);
    tap(await cellOf(container, d));

    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    const noteSheet = await screen.findByRole("dialog", { name: "Add a note" });
    fireEvent.change(within(noteSheet).getByLabelText("Note"), { target: { value: "Maintenance" } });
    fireEvent.click(within(noteSheet).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      const row = demoLoad().overrides.find((o) => o.room_id === "demo-room-sea" && o.date === d);
      expect(row?.note).toBe("Maintenance");
    });
    await waitFor(() => {
      const c = container.querySelector(`[data-date="${d}"]`);
      expect(c?.querySelector(".bg-ink-3")).toBeTruthy(); // the note dot indicator
    });
  });

  it("saves a per-night price and clears the selection on Escape", async () => {
    const { container } = renderCalendar();
    const d = addDays(today, 20);
    tap(await cellOf(container, d));

    fireEvent.change(screen.getByLabelText("Price per night"), { target: { value: "3000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      const row = demoLoad().overrides.find((o) => o.room_id === "demo-room-sea" && o.date === d);
      expect(row?.price_override).toBe(3000);
    });

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit dates" })).toBeNull();
    });
  });
});
