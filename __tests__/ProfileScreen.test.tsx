import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ProfileData } from "@/lib/hooks/useProfile";

// Profile data, the toast, the name write, and the account actions are stubbed;
// a real QueryClientProvider lets the screen's invalidateQueries no-op.
const hoisted = vi.hoisted(() => ({
  profile: null as ProfileData | null,
  toast: vi.fn(),
  updateFullName: vi.fn(),
  logout: vi.fn(),
  exitDemo: vi.fn(),
  navigate: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/lib/hooks/useProfile", () => ({
  useProfile: () => ({ data: hoisted.profile, isLoading: false, isError: false, refetch: vi.fn() }),
  profileKeys: { all: ["profile"] },
}));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ toast: hoisted.toast }) }));
vi.mock("@/lib/supabase", () => ({ updateFullName: hoisted.updateFullName }));
vi.mock("@/lib/hooks/useAccountActions", () => ({
  useAccountActions: () => ({
    logout: hoisted.logout,
    exitDemo: hoisted.exitDemo,
    navigate: hoisted.navigate,
  }),
}));
// Switching property persists through a server action — stub it (the screen only
// needs the local mirror to update before it pushes to the paywall).
vi.mock("@/lib/actions/properties", () => ({
  setActiveProperty: vi.fn(async () => ({ ok: true })),
  listProperties: vi.fn(async () => ({
    properties: [],
    activePropertyId: null,
    canAddProperty: false,
  })),
  createPropertyWithRooms: vi.fn(),
}));
// The per-property section links to the paywall.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: hoisted.push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/settings/profile",
}));
// Plans are per property (docs/12 P2) — the screen lists them with their own pills.
vi.mock("@/lib/hooks/useProperties", () => ({
  propertyKeys: { all: ["properties"] },
  DEMO_PROPERTY_ID: "demo-property",
  useProperties: () => ({
    data: {
      properties: [
        { id: "p1", name: "Aira – The Beach House", location: "Anjuna", tier: "pro", roomCount: 6 },
        { id: "p2", name: "Hilltop Cottage", location: "Chorla", tier: "free", roomCount: 3 },
      ],
      activePropertyId: "p1",
      canAddProperty: true,
    },
    isLoading: false,
  }),
}));

import { ProfileScreen } from "@/components/profile/ProfileScreen";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";

const SIGNED_IN: ProfileData = {
  demo: false,
  fullName: "Harish Gouda",
  email: "hari@example.com",
  propertyName: "Aira – The Beach House",
  propertyLocation: "Anjuna",
  isPro: true,
};
const DEMO: ProfileData = {
  demo: true,
  fullName: null,
  email: null,
  propertyName: "Sea Breeze Homestay",
  propertyLocation: "Anjuna",
  isPro: false,
};

function renderScreen() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <ActivePropertyProvider>
        <ProfileScreen />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  hoisted.toast.mockReset();
  hoisted.updateFullName.mockReset().mockResolvedValue(undefined);
  hoisted.logout.mockReset();
  hoisted.exitDemo.mockReset();
  hoisted.navigate.mockReset();
});
afterEach(cleanup);

describe("ProfileScreen — signed in", () => {
  beforeEach(() => {
    hoisted.profile = SIGNED_IN;
  });

  it("shows the name, email, and every property with its own plan", async () => {
    renderScreen();
    expect(screen.getByText("Harish Gouda")).toBeInTheDocument();
    expect(screen.getByText("hari@example.com")).toBeInTheDocument();
    // Plans are per property: each one is listed with its own pill.
    expect(await screen.findByText("Aira – The Beach House")).toBeInTheDocument();
    expect(screen.getByText("Hilltop Cottage")).toBeInTheDocument();
    expect(screen.getByText("Pro")).toBeInTheDocument();
    expect(screen.getByText("Free")).toBeInTheDocument();
  });

  it("manage plan opens the paywall for the property tapped", async () => {
    renderScreen();
    const rows = await screen.findAllByRole("button", { name: /manage plan/i });
    await userEvent.click(rows[1]); // the second property
    expect(hoisted.push).toHaveBeenCalledWith("/paywall");
  });

  it("keeps Save disabled until the name changes", async () => {
    renderScreen();
    const save = screen.getByRole("button", { name: /save changes/i });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/full name/i), "x");
    expect(save).toBeEnabled();
  });

  it("saves the new name and confirms", async () => {
    renderScreen();
    const input = screen.getByLabelText(/full name/i);
    await userEvent.clear(input);
    await userEvent.type(input, "Hari G");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect(hoisted.updateFullName).toHaveBeenCalledWith("Hari G");
    await waitFor(() => expect(hoisted.toast).toHaveBeenCalledWith("Profile saved", "success"));
  });

  it("shows an error toast when the save fails", async () => {
    hoisted.updateFullName.mockRejectedValueOnce(new Error("nope"));
    renderScreen();
    await userEvent.type(screen.getByLabelText(/full name/i), " Jr");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() =>
      expect(hoisted.toast).toHaveBeenCalledWith("Couldn't save — try again", "error"),
    );
  });

  it("signs out", async () => {
    renderScreen();
    await userEvent.click(screen.getByRole("button", { name: /sign out/i }));
    expect(hoisted.logout).toHaveBeenCalled();
  });
});

describe("ProfileScreen — demo", () => {
  beforeEach(() => {
    hoisted.profile = DEMO;
  });

  it("offers a create-account exit instead of an editable profile", async () => {
    renderScreen();
    expect(screen.getByText(/demo mode/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /save changes/i })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /create free account/i }));
    expect(hoisted.exitDemo).toHaveBeenCalledWith("/signup");
  });
});
