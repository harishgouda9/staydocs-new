import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { StatsScreen } from "@/components/stats/StatsScreen";
import { resetDemoStore } from "@/lib/demo-store";

// The back chevron is a next/link; stub the app router so it renders unmounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/stats",
}));

/**
 * Statistics (14B) — demo mode computes from the sessionStorage demo store and
 * never hits the network, so the same components render exactly as for real data.
 * The demo seed is relative to today (IST), so "This month" always has bookings.
 */
function renderStats() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>
        <StatsScreen />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
});

describe("StatsScreen", () => {
  it("renders the statistics page from the demo store with a back link to Today", async () => {
    renderStats();

    expect(screen.getByRole("heading", { name: "Statistics" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/today");

    // Default range is This month, and the demo seed has bookings this month.
    expect(screen.getByRole("tab", { name: /this month/i })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Occupancy")).toBeInTheDocument(); // KPI label (unique)
    expect(screen.getByText("ADR")).toBeInTheDocument();
    expect(screen.getByText("Bookings")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Revenue" })).toBeInTheDocument(); // trend section
    expect(screen.getByText("By source")).toBeInTheDocument();
  });

  it("recomputes when the range changes and shows the empty state for a period with no data", async () => {
    const user = userEvent.setup();
    renderStats();

    // Month has data first.
    await screen.findByText("Occupancy");

    // Switch to a custom range far in the past — recompute yields no data.
    await user.click(screen.getByRole("tab", { name: /custom/i }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2000-01-31" } });

    expect(await screen.findByText("No data for this period yet")).toBeInTheDocument();
    expect(screen.queryByText("Occupancy")).toBeNull();
  });
});
