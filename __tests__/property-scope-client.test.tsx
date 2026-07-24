/**
 * Layer 1 of the multi-property scope guarantee (docs/12 P3) — the CLIENT half.
 *
 * Two things are proven here:
 *  1. The key sweep: every property-scoped React Query key changes when the active
 *     property changes, so one property's cache can never be served to another.
 *  2. The switcher race: a form captures its property WHEN IT OPENS, so switching
 *     the active property mid-flow cannot retarget the write that is in progress.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  setActiveProperty: vi.fn(async () => ({ ok: true as const })),
  data: {
    properties: [
      { id: "A", name: "Sunrise Homestay", location: "Anjuna", tier: "pro", roomCount: 4 },
      { id: "B", name: "Hilltop Cottage", location: "Chorla", tier: "free", roomCount: 2 },
    ],
    activePropertyId: "A",
    canAddProperty: true,
  },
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
vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => false }));

import { PROPERTY_SCOPED_KEYS } from "@/lib/hooks/keys";
import { PropertyScopeNote } from "@/components/property/PropertyScopeNote";
import {
  ActivePropertyProvider,
  useActiveProperty,
  useActivePropertyId,
  useCapturedPropertyId,
} from "@/components/providers/ActivePropertyProvider";

afterEach(cleanup);
beforeEach(() => {
  h.setActiveProperty.mockClear();
  h.data = {
    properties: [
      { id: "A", name: "Sunrise Homestay", location: "Anjuna", tier: "pro", roomCount: 4 },
      { id: "B", name: "Hilltop Cottage", location: "Chorla", tier: "free", roomCount: 2 },
    ],
    activePropertyId: "A",
    canAddProperty: true,
  };
});

// ── 1. The key sweep ─────────────────────────────────────────────────────────

describe("query-key sweep — no hook may be account-wide", () => {
  it("registers every property-scoped key family", () => {
    // A guard against silently dropping a family from the registry.
    expect(Object.keys(PROPERTY_SCOPED_KEYS).length).toBeGreaterThanOrEqual(10);
  });

  it("EVERY registered key changes when the property changes", () => {
    const offenders: string[] = [];
    for (const [name, keyFor] of Object.entries(PROPERTY_SCOPED_KEYS)) {
      const a = JSON.stringify(keyFor("A"));
      const b = JSON.stringify(keyFor("B"));
      if (a === b) offenders.push(name);
    }
    // Naming them makes a regression obvious instead of "expected true to be false".
    expect(offenders).toEqual([]);
  });

  it("every registered key actually contains the property id", () => {
    const offenders = Object.entries(PROPERTY_SCOPED_KEYS)
      .filter(([, keyFor]) => !keyFor("A").includes("A"))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });
});

// ── 2. The switcher race ─────────────────────────────────────────────────────

/**
 * Stands in for any write form: it latches its property on mount (exactly as
 * QuickAddForm/the calendar panel/the connect sheet do) and reports what it WOULD
 * submit, alongside the live active property.
 */
function FormProbe() {
  const captured = useCapturedPropertyId();
  const live = useActivePropertyId();
  const { switchTo } = useActiveProperty();
  return (
    <div>
      <span data-testid="captured">{captured ?? "none"}</span>
      <span data-testid="live">{live ?? "none"}</span>
      <PropertyScopeNote propertyId={captured} />
      <button type="button" onClick={() => switchTo("B")}>
        switch to B
      </button>
    </div>
  );
}

function renderProbe() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ActivePropertyProvider>
        <FormProbe />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

describe("switcher race — a mid-flow switch cannot retarget an open form", () => {
  it("the form keeps the property it opened on, even after the owner switches", async () => {
    renderProbe();
    expect(screen.getByTestId("captured")).toHaveTextContent("A");
    expect(screen.getByTestId("live")).toHaveTextContent("A");

    await userEvent.click(screen.getByRole("button", { name: /switch to b/i }));

    // The rest of the app has moved to B…
    expect(screen.getByTestId("live")).toHaveTextContent("B");
    // …but this form still writes to A, the property it was opened on.
    expect(screen.getByTestId("captured")).toHaveTextContent("A");
  });

  it("the sheet header keeps naming the property the write will land on", async () => {
    renderProbe();
    expect(screen.getByText(/Sunrise Homestay/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /switch to b/i }));

    // Still Sunrise — the UI must not claim the write is going somewhere else.
    expect(screen.getByText(/Sunrise Homestay/)).toBeInTheDocument();
    expect(screen.queryByText(/Hilltop Cottage/)).toBeNull();
  });

  it("names the property only when the account holds more than one", () => {
    h.data = {
      properties: [
        { id: "A", name: "Sunrise Homestay", location: "Anjuna", tier: "pro", roomCount: 4 },
      ],
      activePropertyId: "A",
      canAddProperty: true,
    };
    renderProbe();
    // One property — there is nothing to disambiguate, so no header line.
    expect(screen.queryByText(/Sunrise Homestay/)).toBeNull();
  });
});
