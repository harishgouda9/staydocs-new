import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";
import { RoomsSettings } from "@/components/settings/RoomsSettings";
import { demoAddRoom, demoLoadAll, resetDemoStore } from "@/lib/demo-store";

// next/link + UpgradeModal reach the app router — stub it so they render unmounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/settings/rooms",
}));

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ActivePropertyProvider>
        <RoomsSettings />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetDemoStore();
  sessionStorage.setItem("sd_demo", "1");
});

describe("RoomsSettings — list", () => {
  it("shows the seeded demo rooms with capacity and usual price", async () => {
    renderScreen();

    expect(await screen.findByText("Sea View")).toBeInTheDocument();
    expect(screen.getByText("Garden")).toBeInTheDocument();
    expect(screen.getByText(/Sleeps 2/)).toBeInTheDocument();
    expect(screen.getByText(/Sleeps 3/)).toBeInTheDocument();
  });
});

describe("RoomsSettings — add a room (demo)", () => {
  it("adds a room through the sheet and it lands in the demo store", async () => {
    const user = userEvent.setup();
    renderScreen();
    await screen.findByText("Sea View");

    await user.click(screen.getByRole("button", { name: "Add a room" }));
    const sheet = await screen.findByRole("dialog", { name: "Add a room" });

    await user.type(within(sheet).getByLabelText("Room name"), "Pool Deck");
    await user.clear(within(sheet).getByLabelText("Usual price per night"));
    await user.type(within(sheet).getByLabelText("Usual price per night"), "3200");
    await user.click(within(sheet).getByRole("button", { name: "Add room" }));

    expect(await screen.findByText("Pool Deck")).toBeInTheDocument();
    const saved = demoLoadAll().rooms.find((r) => r.name === "Pool Deck");
    expect(saved).toBeDefined();
    expect(saved?.default_price).toBe(3200);
  });

  it("rejects an empty name with friendly copy and saves nothing", async () => {
    const user = userEvent.setup();
    renderScreen();
    await screen.findByText("Sea View");

    await user.click(screen.getByRole("button", { name: "Add a room" }));
    const sheet = await screen.findByRole("dialog", { name: "Add a room" });
    await user.click(within(sheet).getByRole("button", { name: "Add room" }));

    expect(await within(sheet).findByText("Give the room a name.")).toBeInTheDocument();
    expect(demoLoadAll().rooms).toHaveLength(2);
  });
});

describe("RoomsSettings — edit a room (demo)", () => {
  it("renames a room and every booking of that room keeps the new name", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByText("Sea View"));
    const sheet = await screen.findByRole("dialog", { name: "Edit room" });

    const nameField = within(sheet).getByLabelText("Room name");
    await user.clear(nameField);
    await user.type(nameField, "Sea Breeze");
    await user.click(within(sheet).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Sea Breeze")).toBeInTheDocument();

    const store = demoLoadAll();
    const renamed = store.rooms.find((r) => r.id === "demo-room-sea");
    expect(renamed?.name).toBe("Sea Breeze");
    // The demo store denormalises room_name onto bookings — a rename must follow.
    const seaBookings = store.bookings.filter((b) => b.room_id === "demo-room-sea");
    expect(seaBookings.length).toBeGreaterThan(0);
    expect(seaBookings.every((b) => b.room_name === "Sea Breeze")).toBe(true);
  });
});

describe("RoomsSettings — free room cap (spec: 5 rooms, upgrade past that)", () => {
  it("adding a 6th room opens the upgrade modal and saves nothing", async () => {
    // Seed to the cap: 2 seeded rooms + 3 more = 5.
    for (const name of ["Third", "Fourth", "Fifth"]) {
      const result = demoAddRoom({ name, capacity: 2, defaultPrice: 1000 });
      expect(result.ok).toBe(true);
    }

    const user = userEvent.setup();
    renderScreen();
    await screen.findByText("Fifth");

    await user.click(screen.getByRole("button", { name: "Add a room" }));
    const sheet = await screen.findByRole("dialog", { name: "Add a room" });
    await user.type(within(sheet).getByLabelText("Room name"), "Sixth");
    await user.click(within(sheet).getByRole("button", { name: "Add room" }));

    const modal = await screen.findByRole("dialog", { name: "Upgrade to Pro" });
    expect(within(modal).getByText(/up to 5 rooms/)).toBeInTheDocument();

    await waitFor(() => {
      expect(demoLoadAll().rooms).toHaveLength(5);
    });
  });
});
