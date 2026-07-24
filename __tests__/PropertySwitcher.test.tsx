/**
 * Property switcher (docs/12 P2) — the sheet, the active-property mirror, and the
 * property-scoped query keys that make switching safe.
 *
 * The key invariant under test: switching changes the active id, which changes
 * every property-scoped query key. A different key is a different cache entry, so
 * a screen re-renders from empty (skeletons) instead of flashing the other
 * property's rows — the P2 gate.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  setActiveProperty: vi.fn(async () => ({ ok: true as const })),
  demo: false,
  data: {
    properties: [
      { id: "p1", name: "Aira – The Beach House", location: "Anjuna", tier: "pro", roomCount: 6 },
      { id: "p2", name: "Hilltop Cottage", location: "Chorla", tier: "free", roomCount: 3 },
    ],
    activePropertyId: "p1",
    canAddProperty: true,
  } as {
    properties: Array<{
      id: string;
      name: string;
      location: string | null;
      tier: "free" | "pro" | "max";
      roomCount: number;
    }>;
    activePropertyId: string | null;
    canAddProperty: boolean;
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: h.push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/today",
}));
vi.mock("@/lib/actions/properties", () => ({
  setActiveProperty: h.setActiveProperty,
  listProperties: vi.fn(),
  createPropertyWithRooms: vi.fn(),
}));
vi.mock("@/lib/hooks/useProperties", () => ({
  propertyKeys: { all: ["properties"] },
  DEMO_PROPERTY_ID: "demo-property",
  useProperties: () => ({ data: h.data, isLoading: false }),
}));
vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => h.demo }));

import { PropertySwitcherSheet } from "@/components/property/PropertySwitcherSheet";
import {
  ActivePropertyProvider,
  useActivePropertyId,
} from "@/components/providers/ActivePropertyProvider";
import { bookingKeys } from "@/lib/hooks/keys";

function Probe() {
  return <div data-testid="active-id">{useActivePropertyId() ?? "none"}</div>;
}

function renderSheet() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ActivePropertyProvider>
        <Probe />
        <PropertySwitcherSheet open onClose={() => {}} />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.push.mockReset();
  h.setActiveProperty.mockClear();
  h.demo = false;
  h.data = {
    properties: [
      { id: "p1", name: "Aira – The Beach House", location: "Anjuna", tier: "pro", roomCount: 6 },
      { id: "p2", name: "Hilltop Cottage", location: "Chorla", tier: "free", roomCount: 3 },
    ],
    activePropertyId: "p1",
    canAddProperty: true,
  };
});
afterEach(cleanup);

describe("PropertySwitcherSheet — the list", () => {
  it("lists every property with its own plan and room count", () => {
    renderSheet();
    expect(screen.getByText("Aira – The Beach House")).toBeInTheDocument();
    expect(screen.getByText("Hilltop Cottage")).toBeInTheDocument();
    expect(screen.getByText("Pro")).toBeInTheDocument();
    expect(screen.getByText("Free")).toBeInTheDocument();
    expect(screen.getByText(/Anjuna · 6 rooms/)).toBeInTheDocument();
    expect(screen.getByText(/Chorla · 3 rooms/)).toBeInTheDocument();
  });

  it("marks only the active property", () => {
    renderSheet();
    const rows = screen.getAllByRole("button", { name: /Aira|Hilltop/ });
    expect(rows[0]).toHaveAttribute("aria-current", "true");
    expect(rows[1]).not.toHaveAttribute("aria-current");
  });

  it("with ONE property still offers the sheet — one row plus Add a property", () => {
    h.data = {
      properties: [
        { id: "p1", name: "Aira – The Beach House", location: "Anjuna", tier: "free", roomCount: 4 },
      ],
      activePropertyId: "p1",
      canAddProperty: true,
    };
    renderSheet();
    expect(screen.getAllByRole("button", { name: /Aira/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /add a property/i })).toBeInTheDocument();
  });
});

describe("PropertySwitcherSheet — switching", () => {
  it("switching updates the active property and persists the choice", async () => {
    renderSheet();
    expect(screen.getByTestId("active-id")).toHaveTextContent("p1");

    await userEvent.click(screen.getByRole("button", { name: /Hilltop Cottage/ }));

    // The mirror flips immediately — this is what re-keys every scoped query.
    expect(screen.getByTestId("active-id")).toHaveTextContent("p2");
    await waitFor(() => expect(h.setActiveProperty).toHaveBeenCalledWith("p2"));
  });

  it("Manage plan opens the paywall for the property in view", async () => {
    renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /manage plan/i }));
    expect(h.push).toHaveBeenCalledWith("/paywall");
  });
});

describe("PropertySwitcherSheet — demo mode", () => {
  it("shows the demo note instead of Add a property, and never persists", async () => {
    h.demo = true;
    h.data = {
      properties: [
        { id: "demo-property", name: "Sea Breeze", location: "Anjuna", tier: "free", roomCount: 4 },
      ],
      activePropertyId: "demo-property",
      canAddProperty: false,
    };
    renderSheet();
    expect(screen.queryByRole("button", { name: /add a property/i })).toBeNull();
    expect(screen.getByText(/adding properties needs an account/i)).toBeInTheDocument();
    expect(h.setActiveProperty).not.toHaveBeenCalled();
  });
});

describe("property-scoped query keys", () => {
  it("each property gets its own cache entry, so switching cannot serve stale rows", () => {
    expect(bookingKeys.active("p1")).not.toEqual(bookingKeys.active("p2"));
    expect(bookingKeys.lists("p1")).not.toEqual(bookingKeys.lists("p2"));
  });

  it("the bare prefixes still match every property's slice (invalidation)", () => {
    // React Query matches by prefix — invalidating the prefix refreshes all of them.
    expect(bookingKeys.active("p1").slice(0, 2)).toEqual([...bookingKeys.activeAll]);
    expect(bookingKeys.lists("p1").slice(0, 2)).toEqual([...bookingKeys.listsAll]);
  });
});
