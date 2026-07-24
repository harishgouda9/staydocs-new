import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { TodayView } from "@/components/today/TodayView";
import { demoCancel, demoLoadAll, resetDemoStore } from "@/lib/demo-store";

// The body uses next/link (stats strip, booking cards) and the demo hero reaches
// useRouter via useAccountActions — stub the app router so it renders unmounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/today",
}));

// The top bar pulls in the sync pill + notification bell (their own tests cover
// them); stub it so these tests stay focused on the restructured Today body.
vi.mock("@/components/shell/TopBar", () => ({ TopBar: () => null }));

/**
 * Today (T1) restructure — demo mode reads the sessionStorage demo store and never
 * hits the network, so the same components render exactly as they do for real data.
 */
function renderToday() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>
        <TodayView />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

/** Assert the given nodes appear top-to-bottom in document order. */
function assertInOrder(nodes: HTMLElement[]) {
  for (let i = 1; i < nodes.length; i += 1) {
    const rel = nodes[i - 1].compareDocumentPosition(nodes[i]);
    expect(rel & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
}

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
});

describe("TodayView — layout order", () => {
  it("renders greeting → stats strip → search → toggle → list, top to bottom", async () => {
    renderToday();
    const greeting = await screen.findByRole("heading", { name: /good (morning|afternoon|evening)/i });
    const stats = screen.getByRole("link", { name: /view statistics/i });
    const search = screen.getByRole("searchbox");
    const toggle = screen.getByRole("tablist");
    const listCard = screen.getByRole("link", { name: /ravi kumar/i }); // today's check-in

    assertInOrder([greeting, stats, search, toggle, listCard]);
  });
});

describe("TodayView — check-in/out toggle", () => {
  it("defaults to check-ins, shows live counts, and switches the list", async () => {
    const user = userEvent.setup();
    renderToday();

    const inTab = await screen.findByRole("tab", { name: /check-ins/i });
    const outTab = screen.getByRole("tab", { name: /check-outs/i });

    // Default is check-ins.
    expect(inTab).toHaveAttribute("aria-selected", "true");
    expect(outTab).toHaveAttribute("aria-selected", "false");

    // Live counts: one arrival (Ravi), one departure (Meera) in the demo seed.
    expect(inTab).toHaveTextContent(/check-ins\s*\(1\)/i);
    expect(outTab).toHaveTextContent(/check-outs\s*\(1\)/i);

    // The check-ins list shows the arrival, not the departure.
    expect(screen.getByRole("link", { name: /ravi kumar/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /meera nair/i })).toBeNull();

    // Toggle to check-outs — the list swaps.
    await user.click(outTab);
    expect(outTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: /meera nair/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /ravi kumar/i })).toBeNull();
  });

  it("shows the per-mode empty states when nothing checks in or out", async () => {
    const user = userEvent.setup();
    const all = demoLoadAll().bookings;
    demoCancel(all.find((b) => b.guest_name === "Ravi Kumar")!.id); // today's arrival
    demoCancel(all.find((b) => b.guest_name === "Meera Nair")!.id); // today's departure

    renderToday();

    expect(await screen.findByText("No check-ins today")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /check-outs/i }));
    expect(screen.getByText("No check-outs today")).toBeInTheDocument();
  });
});

describe("TodayView — booking card source + actions", () => {
  it("names the booking source in words on the card", async () => {
    renderToday();
    // Ravi Kumar is today's check-in; his source is walk_in → "Walk-in".
    await screen.findByRole("link", { name: /ravi kumar/i });
    expect(screen.getByText("Walk-in")).toBeInTheDocument();
  });

  it("opens a 3-dot menu offering edit and cancel", async () => {
    const user = userEvent.setup();
    renderToday();
    await screen.findByRole("link", { name: /ravi kumar/i });

    await user.click(screen.getByRole("button", { name: /booking options/i }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /edit booking/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /cancel booking/i })).toBeInTheDocument();
  });

  it("cancels a booking from the menu (after confirm) and drops it from the list", async () => {
    const user = userEvent.setup();
    renderToday();
    await screen.findByRole("link", { name: /ravi kumar/i });

    await user.click(screen.getByRole("button", { name: /booking options/i }));
    await user.click(screen.getByRole("menuitem", { name: /cancel booking/i }));
    await user.click(screen.getByRole("button", { name: /yes, cancel/i }));

    await waitFor(() => expect(screen.queryByRole("link", { name: /ravi kumar/i })).toBeNull());
  });
});

describe("TodayView — stats strip + search", () => {
  it("makes the stats strip a tap target that navigates to /stats", async () => {
    renderToday();
    const stats = await screen.findByRole("link", { name: /view statistics/i });
    expect(stats).toHaveAttribute("href", "/stats");
  });

  it("search finds a guest by name and links to their booking detail", async () => {
    const user = userEvent.setup();
    const anita = demoLoadAll().bookings.find((b) => b.guest_name === "Anita Desai")!;

    renderToday();
    const box = await screen.findByRole("searchbox");
    await user.type(box, "Anita");

    const result = await screen.findByRole("link", { name: /anita desai/i });
    expect(result).toHaveAttribute("href", `/bookings/${anita.id}`);
  });

  it("hides search results until something is typed", async () => {
    renderToday();
    // Anita is not a today check-in/out, so she only ever appears as a search hit.
    await screen.findByRole("searchbox");
    expect(screen.queryByRole("link", { name: /anita desai/i })).toBeNull();
  });
});
