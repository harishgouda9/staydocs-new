/**
 * Channels screen — instant sync is the hero, calendar link is the quiet fallback
 * (docs/12 P4).
 *
 * The three things worth pinning down: the CTA is chosen by the ACTIVE PROPERTY's
 * own tier (a Free property must see the upsell even on an account that also owns a
 * Pro one), the calendar-link section remembers whether it was open for the
 * session, and demo mode renders the whole hero with no network at all.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Tier = "free" | "pro" | "max";

const h = vi.hoisted(() => ({
  demo: false,
  tier: "pro" as "free" | "pro" | "max",
  /** Does the active property already have instant sync on? */
  connected: false,
  /** CHANNEX_ENABLED, as the server reports it. */
  enabled: true,
  connectProperty: vi.fn(async () => ({ ok: true as const })),
  rooms: [{ id: "r1", name: "Sea View", ical_export_token: "tok-sea" }],
  channels: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => h.demo }));

vi.mock("@/lib/hooks/useProperties", () => ({
  propertyKeys: { all: ["properties"] },
  DEMO_PROPERTY_ID: "demo-property",
  useProperties: () => ({
    data: h.demo
      ? {
          properties: [
            { id: "demo-property", name: "Seaview Homestay", location: "Anjuna", tier: "free", roomCount: 4 },
          ],
          activePropertyId: "demo-property",
          canAddProperty: false,
        }
      : {
          properties: [
            { id: "p1", name: "Aira – The Beach House", location: "Anjuna", tier: h.tier, roomCount: 4 },
            // A second, always-Pro property: proves the hero reads the ACTIVE one's
            // tier, not "does this account have any paid property".
            { id: "p2", name: "Hilltop Cottage", location: "Chorla", tier: "pro", roomCount: 3 },
          ],
          activePropertyId: "p1",
          canAddProperty: true,
        },
    isLoading: false,
  }),
}));

vi.mock("@/lib/actions/properties", () => ({
  setActiveProperty: vi.fn(async () => ({ ok: true })),
  listProperties: vi.fn(),
  createPropertyWithRooms: vi.fn(),
}));

vi.mock("@/lib/actions/channex", () => ({
  getInstantSyncState: vi.fn(async () => ({
    ok: true,
    enabled: h.enabled,
    tier: h.tier,
    limit: h.tier === "free" ? 0 : 1,
    used: h.connected ? 1 : 0,
    properties: [
      {
        id: "p1",
        name: "Aira – The Beach House",
        connection: h.connected
          ? { status: "active", activeOtas: ["booking"], lastFullSyncAt: null, syncError: null }
          : null,
        roomTypes: [],
      },
    ],
  })),
  connectProperty: h.connectProperty,
  activateOtaChannel: vi.fn(),
  disconnectProperty: vi.fn(),
  triggerFullSync: vi.fn(),
  createRoomTypeGroup: vi.fn(),
  switchOtaToChannex: vi.fn(),
}));

vi.mock("@/lib/actions/channels", () => ({
  connectChannel: vi.fn(),
  syncChannelNow: vi.fn(),
  setChannelAutoSync: vi.fn(),
  disconnectChannel: vi.fn(),
  rotateChannelExportToken: vi.fn(),
  rotateRoomExportToken: vi.fn(),
}));

/** Minimal browser client for useChannelsData's three reads. */
vi.mock("@/lib/supabase", () => {
  function from(table: string) {
    const rows =
      table === "rooms" ? h.rooms : table === "channels" ? h.channels : ([] as unknown[]);
    const b: Record<string, unknown> = {
      select: () => b,
      eq: () => b,
      order: () => b,
      update: () => b,
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
    };
    return b;
  }
  return { getBrowserClient: () => ({ from }) };
});

import { ChannelsScreen } from "@/components/channels/ChannelsScreen";
import { ActivePropertyProvider } from "@/components/providers/ActivePropertyProvider";

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ActivePropertyProvider>
        <ChannelsScreen />
      </ActivePropertyProvider>
    </QueryClientProvider>,
  );
}

/** The hero always renders the pitch — wait for it before asserting on the branch. */
async function waitForHero() {
  await screen.findByText("Your rooms update on every site in seconds.");
}

beforeEach(() => {
  h.demo = false;
  h.tier = "pro";
  h.connected = false;
  h.enabled = true;
  h.channels = [];
  h.connectProperty.mockClear();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe("the hero comes first", () => {
  it("puts instant sync above the calendar link in the document", async () => {
    renderScreen();
    await waitForHero();

    const hero = screen.getByRole("heading", { name: "Instant sync" });
    const calendar = screen.getByRole("button", { name: /calendar link/i });
    // Node.compareDocumentPosition: 4 = calendar follows the hero.
    expect(hero.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("always sells the same three benefits and the speed difference", async () => {
    renderScreen();
    await waitForHero();

    expect(
      screen.getByText("Bookings from Airbnb, Booking.com and Agoda appear instantly"),
    ).toBeInTheDocument();
    expect(screen.getByText("A walk-in here blocks the room everywhere in seconds")).toBeInTheDocument();
    expect(screen.getByText("No copying and pasting calendar links")).toBeInTheDocument();
    expect(screen.getByText("Instant sync — updates in seconds")).toBeInTheDocument();
    expect(
      screen.getByText("Calendar link — updates every 30 minutes to a few hours"),
    ).toBeInTheDocument();
  });
});

describe("the CTA follows the ACTIVE property's tier", () => {
  it("Free property — upsell footer and See plans, no turn-on button", async () => {
    h.tier = "free";
    renderScreen();
    await waitForHero();

    // Priced from the matrix, not a literal in the component.
    expect(screen.getByText("Included with Pro — ₹999/month for this property")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /see plans/i })).toHaveAttribute("href", "/paywall");
    expect(screen.queryByRole("button", { name: /turn on instant sync/i })).toBeNull();
  });

  it.each(["pro", "max"] as Tier[])("%s property — the ink turn-on CTA, no upsell", async (tier) => {
    h.tier = tier;
    renderScreen();
    await waitForHero();

    const cta = await screen.findByRole("button", { name: /turn on instant sync/i });
    expect(cta).toBeInTheDocument();
    expect(screen.queryByText(/included with pro/i)).toBeNull();

    await userEvent.click(cta);
    await waitFor(() => expect(h.connectProperty).toHaveBeenCalledWith("p1"));
  });

  it("connected property — the per-site status chips render inside the hero", async () => {
    h.connected = true;
    renderScreen();
    await waitForHero();

    // Booking.com is on instant sync; the rest are not connected yet.
    expect(await screen.findByText("On")).toBeInTheDocument();
    expect(screen.getAllByText("Not connected").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /turn on instant sync/i })).toBeNull();
  });

  it("a Free property is upsold even though the account owns a Pro property", async () => {
    h.tier = "free";
    renderScreen();
    await waitForHero();
    // p2 is Pro. Reading the account tier here would have hidden the upsell.
    expect(screen.getByText(/included with pro/i)).toBeInTheDocument();
  });
});

describe("the calendar link section", () => {
  it("starts collapsed, with a Free pill", async () => {
    renderScreen();
    await waitForHero();

    const row = screen.getByRole("button", { name: /calendar link/i });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Free")).toBeInTheDocument();
    expect(screen.queryByText(/the simple way/i)).toBeNull();
  });

  it("expands to the existing connect + share UI", async () => {
    renderScreen();
    await waitForHero();

    await userEvent.click(screen.getByRole("button", { name: /calendar link/i }));

    expect(
      screen.getByText("The simple way — works on every plan, updates on each site's own schedule."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /connect a site/i })).toBeInTheDocument();
    expect(screen.getByText("Share your calendar")).toBeInTheDocument();
    expect(screen.getByText("Sea View")).toBeInTheDocument();
  });

  it("remembers it was opened for the rest of the session", async () => {
    const first = renderScreen();
    await waitForHero();
    await userEvent.click(screen.getByRole("button", { name: /calendar link/i }));
    expect(screen.getByRole("button", { name: /calendar link/i })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    // Navigate away and back — a fresh mount, same session.
    first.unmount();
    renderScreen();
    await waitForHero();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /calendar link/i })).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
    );
  });

  it("opens by default when instant sync isn't on offer — it is then the only way to sync", async () => {
    h.enabled = false;
    renderScreen();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /calendar link/i })).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
    );
    expect(screen.queryByRole("heading", { name: "Instant sync" })).toBeNull();
  });

  it("a Free property with its one link connected sees the cap notice", async () => {
    h.tier = "free";
    h.channels = [
      {
        id: "c1",
        property_id: "p1",
        channel_type: "airbnb",
        ical_url: "https://example.com/a.ics",
        room_mapping: { mode: "room", room_ids: ["r1"] },
        export_token: "tok-c1",
        last_synced_at: null,
        sync_error: null,
        auto_sync_enabled: true,
        sync_method: "ical",
        created_at: new Date().toISOString(),
      },
    ];
    renderScreen();
    await waitForHero();

    await userEvent.click(screen.getByRole("button", { name: /calendar link/i }));
    expect(screen.getByText(/free plan connects 1 calendar link for this property/i)).toBeInTheDocument();
  });
});

describe("demo mode", () => {
  it("renders the whole hero from fixtures, with the demo note and no network", async () => {
    h.demo = true;
    h.connected = true;
    renderScreen();
    await waitForHero();

    expect(screen.getByRole("heading", { name: "Instant sync" })).toBeInTheDocument();
    expect(screen.getByText("No copying and pasting calendar links")).toBeInTheDocument();
    expect(screen.getByText("Sign in to connect your calendars")).toBeInTheDocument();
    expect(h.connectProperty).not.toHaveBeenCalled();
  });
});
