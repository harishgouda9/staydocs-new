import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// useDemoMode + the toast are stubbed; the real QueryClientProvider is used so
// invalidateQueries is a harmless no-op (no queries are registered in the test).
const hoisted = vi.hoisted(() => ({ demo: false, toast: vi.fn() }));
vi.mock("@/lib/hooks/useDemoMode", () => ({ useDemoMode: () => hoisted.demo }));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ toast: hoisted.toast }) }));

import { SyncPill } from "@/components/shell/SyncPill";

function renderPill() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SyncPill />
    </QueryClientProvider>,
  );
}

function mockFetch(status: number, body: unknown = {}) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

beforeEach(() => {
  hoisted.demo = false;
  hoisted.toast.mockReset();
});
afterEach(cleanup);

describe("SyncPill — manual sync outcomes", () => {
  it("shows a count toast on success", async () => {
    mockFetch(200, { ok: true, imported: 3 });
    renderPill();
    await userEvent.click(screen.getByRole("button", { name: /sync/i }));
    await waitFor(() =>
      expect(hoisted.toast).toHaveBeenCalledWith("Synced — 3 new bookings", "success"),
    );
  });

  it("singularises the count", async () => {
    mockFetch(200, { ok: true, imported: 1 });
    renderPill();
    await userEvent.click(screen.getByRole("button", { name: /sync/i }));
    await waitFor(() =>
      expect(hoisted.toast).toHaveBeenCalledWith("Synced — 1 new booking", "success"),
    );
  });

  it("shows the error toast on a server failure", async () => {
    mockFetch(500, { ok: false });
    renderPill();
    await userEvent.click(screen.getByRole("button", { name: /sync/i }));
    await waitFor(() => expect(hoisted.toast).toHaveBeenCalledWith("Couldn't sync — try again"));
  });

  it("tells the owner to connect a channel when the route 404s (pre-Phase-7 / no channels)", async () => {
    mockFetch(404, { ok: false, reason: "no_channels" });
    renderPill();
    await userEvent.click(screen.getByRole("button", { name: /sync/i }));
    await waitFor(() => expect(hoisted.toast).toHaveBeenCalledWith("Connect a channel first to sync"));
    // Stays idle — no error styling, no crash.
    expect(screen.getByRole("button", { name: /sync/i })).toBeEnabled();
  });

  it("is disabled in demo and explains how to connect, without calling the API", async () => {
    hoisted.demo = true;
    const fetchFn = mockFetch(200, { ok: true, imported: 0 });
    renderPill();
    await userEvent.click(screen.getByRole("button", { name: /sync/i }));
    expect(hoisted.toast).toHaveBeenCalledWith(
      "Sync needs a connected channel. Create an account to connect your channels.",
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
