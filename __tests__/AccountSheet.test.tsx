import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AccountData } from "@/lib/hooks/useAccount";

// Identity + navigation + session are stubbed; the real QueryClientProvider lets
// queryClient.clear() run for real on logout/demo-exit.
const hoisted = vi.hoisted(() => ({
  account: null as AccountData | null,
  replace: vi.fn(),
  push: vi.fn(),
  signOut: vi.fn(),
  clearDemoMode: vi.fn(),
  resetAnalytics: vi.fn(),
}));

vi.mock("@/lib/hooks/useAccount", () => ({ useAccount: () => ({ data: hoisted.account }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: hoisted.replace, push: hoisted.push }),
}));
vi.mock("@/lib/supabase", () => ({ signOut: hoisted.signOut }));
vi.mock("@/lib/demo-mode", () => ({ clearDemoMode: hoisted.clearDemoMode }));
vi.mock("@/lib/analytics", () => ({ resetAnalytics: hoisted.resetAnalytics }));

import { AccountSheet } from "@/components/shell/AccountSheet";

const SIGNED_IN: AccountData = {
  demo: false,
  fullName: "Harish Gouda",
  email: "hari@example.com",
  initials: "HG",
  propertyName: "Aira – The Beach House",
};
const DEMO: AccountData = {
  demo: true,
  fullName: null,
  email: null,
  initials: null,
  propertyName: "Sea Breeze Homestay",
};

function renderSheet() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AccountSheet open onClose={vi.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  hoisted.replace.mockReset();
  hoisted.push.mockReset();
  hoisted.signOut.mockReset().mockResolvedValue(undefined);
  hoisted.clearDemoMode.mockReset();
  hoisted.resetAnalytics.mockReset();
});
afterEach(cleanup);

describe("AccountSheet — signed in", () => {
  beforeEach(() => {
    hoisted.account = SIGNED_IN;
  });

  it("shows the name and email", () => {
    renderSheet();
    expect(screen.getByText("Harish Gouda")).toBeInTheDocument();
    expect(screen.getByText("hari@example.com")).toBeInTheDocument();
  });

  it("logs out: ends the session, then returns to /login", async () => {
    renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(hoisted.signOut).toHaveBeenCalled();
    expect(hoisted.resetAnalytics).toHaveBeenCalled();
    await waitFor(() => expect(hoisted.replace).toHaveBeenCalledWith("/login"));
  });

  it("routes to Profile and Settings", async () => {
    renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /^profile$/i }));
    expect(hoisted.push).toHaveBeenCalledWith("/settings/profile");
    await userEvent.click(screen.getByRole("button", { name: /^settings$/i }));
    expect(hoisted.push).toHaveBeenCalledWith("/settings");
  });

  it("offers no demo exits", () => {
    renderSheet();
    expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /create free account/i })).toBeNull();
  });
});

describe("AccountSheet — demo mode", () => {
  beforeEach(() => {
    hoisted.account = DEMO;
  });

  it("has no log out", () => {
    renderSheet();
    expect(screen.queryByRole("button", { name: /log out/i })).toBeNull();
  });

  it("Sign in clears demo state and goes to /login", async () => {
    renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(hoisted.clearDemoMode).toHaveBeenCalled();
    expect(hoisted.replace).toHaveBeenCalledWith("/login");
  });

  it("Create free account clears demo state and goes to /signup", async () => {
    renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /create free account/i }));
    expect(hoisted.clearDemoMode).toHaveBeenCalled();
    expect(hoisted.replace).toHaveBeenCalledWith("/signup");
  });
});
