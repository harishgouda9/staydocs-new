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

import { ProfileScreen } from "@/components/profile/ProfileScreen";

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
      <ProfileScreen />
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

  it("shows the name, email, property and plan", () => {
    renderScreen();
    expect(screen.getByText("Harish Gouda")).toBeInTheDocument();
    expect(screen.getByText("hari@example.com")).toBeInTheDocument();
    expect(screen.getByText("Aira – The Beach House · Anjuna")).toBeInTheDocument();
    expect(screen.getByText("Pro")).toBeInTheDocument();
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
