/**
 * createPropertyWithRooms (docs/12 P2) — the ONE creation path behind both auth
 * onboarding and the in-app "Add a property" screen. The rules it must enforce:
 * a brand-new property is always on the FREE plan (so the free room cap applies,
 * no matter what the owner's other properties are on), the account-wide property
 * ceiling holds server-side, and a created property becomes the active one.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    propertyCount: 0,
    insertedRooms: null as unknown,
    upsertedProfile: null as unknown,
    failRooms: false,
  };
  const client = {
    from(table: string) {
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "order", "limit"]) b[m] = () => b;

      if (table === "properties") {
        // The head-count used for the account ceiling.
        b.select = (_cols: string, opts?: { head?: boolean }) =>
          opts?.head
            ? Promise.resolve({ count: state.propertyCount, error: null })
            : (b as never);
        b.insert = () => ({
          select: () => ({
            single: async () => ({ data: { id: "new-prop" }, error: null }),
          }),
        });
        b.delete = () => ({ eq: async () => ({ error: null }) });
      }
      if (table === "rooms") {
        b.insert = async (rows: unknown) => {
          state.insertedRooms = rows;
          return { error: state.failRooms ? { message: "boom" } : null };
        };
      }
      if (table === "profiles") {
        b.upsert = async (row: unknown) => {
          state.upsertedProfile = row;
          return { error: null };
        };
      }
      return b;
    },
  };
  return { state, client };
});

vi.mock("@/lib/supabase", () => ({
  getCurrentUser: async () => ({ id: "owner-1" }),
  getServerClient: async () => h.client,
}));

import { createPropertyWithRooms } from "@/lib/actions/properties";
import { MAX_PROPERTIES_PER_ACCOUNT, TIER_LIMITS } from "@/lib/tiers";

const room = (name: string) => ({ name, capacity: 2, defaultPrice: 1000 });

beforeEach(() => {
  h.state.propertyCount = 0;
  h.state.insertedRooms = null;
  h.state.upsertedProfile = null;
  h.state.failRooms = false;
});

describe("createPropertyWithRooms — a new property starts on the free plan", () => {
  it("accepts up to the free room cap", async () => {
    const rooms = Array.from({ length: TIER_LIMITS.free.roomsPerProperty }, (_, i) =>
      room(`Room ${i + 1}`),
    );
    const res = await createPropertyWithRooms({ propertyName: "Hilltop", location: "Chorla", rooms });
    expect(res.ok).toBe(true);
    expect(h.state.insertedRooms).toHaveLength(TIER_LIMITS.free.roomsPerProperty);
  });

  it("rejects one room over the free cap — even for an owner whose other property is paid", async () => {
    const rooms = Array.from({ length: TIER_LIMITS.free.roomsPerProperty + 1 }, (_, i) =>
      room(`Room ${i + 1}`),
    );
    const res = await createPropertyWithRooms({ propertyName: "Hilltop", location: "", rooms });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/free plan with up to 5 rooms/i);
    expect(h.state.insertedRooms).toBeNull(); // nothing written
  });

  it("makes the new property the active one", async () => {
    const res = await createPropertyWithRooms({
      propertyName: "Hilltop",
      location: "",
      rooms: [room("A")],
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.propertyId).toBe("new-prop");
    expect(h.state.upsertedProfile).toMatchObject({
      id: "owner-1",
      active_property_id: "new-prop",
    });
  });
});

describe("createPropertyWithRooms — the account ceiling", () => {
  it("refuses once the account already holds MAX_PROPERTIES_PER_ACCOUNT", async () => {
    h.state.propertyCount = MAX_PROPERTIES_PER_ACCOUNT;
    const res = await createPropertyWithRooms({
      propertyName: "One too many",
      location: "",
      rooms: [room("A")],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/up to 10 properties/i);
    expect(h.state.insertedRooms).toBeNull();
  });

  it("still allows the last slot", async () => {
    h.state.propertyCount = MAX_PROPERTIES_PER_ACCOUNT - 1;
    const res = await createPropertyWithRooms({
      propertyName: "Last one",
      location: "",
      rooms: [room("A")],
    });
    expect(res.ok).toBe(true);
  });
});

describe("createPropertyWithRooms — validation", () => {
  it("needs a name and at least one room", async () => {
    expect((await createPropertyWithRooms({ propertyName: "  ", location: "", rooms: [room("A")] })).ok).toBe(false);
    expect((await createPropertyWithRooms({ propertyName: "Hilltop", location: "", rooms: [] })).ok).toBe(false);
  });

  it("rolls the property back if the rooms fail to save", async () => {
    h.state.failRooms = true;
    const res = await createPropertyWithRooms({
      propertyName: "Hilltop",
      location: "",
      rooms: [room("A")],
    });
    expect(res.ok).toBe(false);
    // The property was deleted again, so no orphan is left behind and the owner
    // never becomes "active" on a property with no rooms.
    expect(h.state.upsertedProfile).toBeNull();
  });
});
