import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoomCalendar } from "@/components/calendar/RoomCalendar";
import { resetDemoStore } from "@/lib/demo-store";
import { addDays, todayIST } from "@/lib/utils";

function renderCalendar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoomCalendar roomId="demo-room-sea" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetDemoStore();
  // Demo mode → demoLoad path, so the calendar never hits the network.
  sessionStorage.setItem("sd_demo", "1");
});

describe("RoomCalendar — pointer multi-drag selects a range", () => {
  it("dragging across three future days opens the panel with a 3-night selection", async () => {
    const { container } = renderCalendar();
    const today = todayIST();
    const start = addDays(today, 20);
    const end = addDays(today, 22);

    const startCell = await waitFor(() => {
      const el = container.querySelector(`[data-date="${start}"]`);
      if (!el) throw new Error("grid not ready");
      return el as HTMLElement;
    });
    const endCell = container.querySelector(`[data-date="${end}"]`) as HTMLElement;

    fireEvent.pointerDown(startCell);
    fireEvent.pointerEnter(endCell);

    expect(await screen.findByText(/3 nights selected/)).toBeTruthy();
  });

  it("a single tap selects one date (a tap is not a drag)", async () => {
    const { container } = renderCalendar();
    const today = todayIST();
    const day = addDays(today, 15);

    const cell = await waitFor(() => {
      const el = container.querySelector(`[data-date="${day}"]`);
      if (!el) throw new Error("grid not ready");
      return el as HTMLElement;
    });

    fireEvent.pointerDown(cell);
    fireEvent.pointerUp(cell);

    expect(await screen.findByText(/1 night selected/)).toBeTruthy();
  });
});
