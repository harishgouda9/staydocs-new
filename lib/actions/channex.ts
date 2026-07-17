"use server";

/**
 * Instant sync (Channex) server actions — CX3 (docs/07 §3/§4, docs/09 CX3).
 *
 * Connect a property, group rooms into a bookable category, turn OTAs on, and
 * resync — all gated behind CHANNEX_ENABLED and the tier cap
 * (TIER_LIMITS.instantSyncProperties, enforced HERE, server-side). Like the
 * booking/channel actions these never throw across the boundary — they return a
 * serializable result the client renders as friendly copy.
 *
 * THE COEXISTENCE INVARIANT (docs/07 §4 — enforced in code, both directions):
 * a property syncs each OTA through exactly ONE method — calendar link OR
 * instant sync, never both. activateOtaChannel refuses when an iCal channel for
 * that (property, OTA) exists and offers the switchover; the mirror-image guard
 * lives in lib/actions/channels.ts connectChannel.
 *
 * Ownership: every read/authorization uses the USER's RLS-scoped client. Writes
 * to channex_connections / channex_room_types use the SERVICE-ROLE client —
 * those tables are server-insert only (0006 RLS, mirrors whatsapp_log).
 */
import { z } from "zod";
import { getCurrentUser, getServerClient, getServiceRoleClient } from "@/lib/supabase";
import { channex, ChannexError } from "@/lib/channex/client";
import { fullSync } from "@/lib/channex/sync";
import { OTA_META, isOtaType, type OtaType } from "@/lib/ical/channels";
import { TIER_LIMITS, currentUserTier, instantSyncCapReached } from "@/lib/tiers";
import type { BookingSource, Database, PlanTier } from "@/lib/database.types";

type ConnectionRow = Database["public"]["Tables"]["channex_connections"]["Row"];
type RoomTypeRow = Database["public"]["Tables"]["channex_room_types"]["Row"];
type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

/** Feature flag (09 CX0) — staging builds run with CHANNEX_ENABLED=true only. */
function channexEnabled(): boolean {
  return process.env.CHANNEX_ENABLED === "true";
}

// ── Result shapes ─────────────────────────────────────────────────────────────

export type ChannexActionCode =
  | "disabled"
  | "auth"
  | "quota"
  | "ical_active"
  | "not_connected"
  | "validation"
  | "error";

export type ChannexActionResult =
  | { ok: true }
  | {
      ok: false;
      code: ChannexActionCode;
      friendly: string;
      /** For code "ical_active": the calendar-link channel the switchover flow targets. */
      channelId?: string;
    };

function fail(code: ChannexActionCode, friendly: string, channelId?: string): ChannexActionResult {
  return channelId ? { ok: false, code, friendly, channelId } : { ok: false, code, friendly };
}

function disabledFail(): ChannexActionResult {
  return fail("disabled", "Instant sync isn't available yet.");
}

function authFail(): ChannexActionResult {
  return fail("auth", "Your session expired. Please sign in again.");
}

// ── Read state (drives the settings UI section) ──────────────────────────────

export interface InstantSyncRoomType {
  id: string;
  name: string;
  roomIds: string[];
  occupancy: number;
  baseRate: number;
  /** True once the group exists on the other side (room type + rate plan ids). */
  live: boolean;
}

export interface InstantSyncConnection {
  status: string; // 'setup' | 'active' | 'error' | 'disabled'
  activeOtas: BookingSource[];
  lastFullSyncAt: string | null;
  syncError: string | null;
}

export interface InstantSyncProperty {
  id: string;
  name: string;
  connection: InstantSyncConnection | null;
  roomTypes: InstantSyncRoomType[];
}

export type InstantSyncState =
  | {
      ok: true;
      enabled: boolean;
      tier: PlanTier;
      /** Instant-sync property allowance for the tier (0 on free). */
      limit: number;
      /** Properties currently connected (not disabled) — counts against limit. */
      used: number;
      properties: InstantSyncProperty[];
    }
  | { ok: false; friendly: string };

/** Everything the instant-sync section needs, in one round trip. RLS-scoped. */
export async function getInstantSyncState(): Promise<InstantSyncState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, friendly: "Your session expired. Please sign in again." };

  const supabase = await getServerClient();
  const [tier, propsRes, connsRes, typesRes] = await Promise.all([
    currentUserTier(supabase),
    supabase.from("properties").select("id,name").order("created_at"),
    supabase.from("channex_connections").select("*"),
    supabase.from("channex_room_types").select("*").order("created_at"),
  ]);

  if (propsRes.error || connsRes.error || typesRes.error) {
    return { ok: false, friendly: "We couldn't load sync settings. Please try again." };
  }

  const conns = (connsRes.data ?? []) as ConnectionRow[];
  const types = (typesRes.data ?? []) as RoomTypeRow[];

  const properties: InstantSyncProperty[] = (propsRes.data ?? []).map((p) => {
    const conn = conns.find((c) => c.property_id === p.id) ?? null;
    return {
      id: p.id,
      name: p.name,
      connection:
        conn && conn.status !== "disabled"
          ? {
              status: conn.status,
              activeOtas: conn.active_channel_types ?? [],
              lastFullSyncAt: conn.last_full_sync_at,
              syncError: conn.sync_error,
            }
          : null,
      roomTypes: types
        .filter((t) => t.property_id === p.id)
        .map((t) => ({
          id: t.id,
          name: t.name,
          roomIds: t.room_ids,
          occupancy: t.occupancy,
          baseRate: Number(t.base_rate),
          live: Boolean(t.channex_room_type_id && t.channex_rate_plan_id),
        })),
    };
  });

  return {
    ok: true,
    enabled: channexEnabled(),
    tier,
    limit: TIER_LIMITS[tier].instantSyncProperties,
    used: conns.filter((c) => c.status !== "disabled").length,
    properties,
  };
}

// ── Connect a property ────────────────────────────────────────────────────────

const connectSchema = z.object({ propertyId: z.string().uuid() });

/**
 * Create the Channex-side property (INR) + the channex_connections row, then
 * register the global webhook (idempotent). Retry-safe: if the connection row
 * already exists, we only re-ensure the webhook.
 */
export async function connectProperty(propertyId: string): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();

  const parsed = connectSchema.safeParse({ propertyId });
  if (!parsed.success) return fail("validation", "We couldn't find that property.");

  const supabase = await getServerClient();
  const { data: property } = await supabase
    .from("properties")
    .select("id,name")
    .eq("id", propertyId)
    .maybeSingle();
  if (!property) return fail("validation", "We couldn't find that property on your account.");

  // Existing rows (RLS scopes to this owner) — for idempotence AND the tier cap.
  const { data: connsRaw, error: connsError } = await supabase
    .from("channex_connections")
    .select("property_id,status");
  if (connsError) return fail("error", "We couldn't check your sync settings. Please try again.");
  const conns = connsRaw ?? [];
  const existing = conns.find((c) => c.property_id === propertyId);

  if (existing && existing.status !== "disabled") {
    // Already connected — just make sure the webhook is registered, then done.
    return ensureGlobalWebhook();
  }

  // Server-side tier cap (docs/08 §3) — the COGS meter. Free tier = 0, always refused.
  const tier = await currentUserTier(supabase);
  const activeCount = conns.filter((c) => c.status !== "disabled").length;
  if (instantSyncCapReached(activeCount, tier)) {
    return fail("quota", quotaCopy(tier));
  }

  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return fail("error", "Instant sync isn't set up on the server yet.");
  }

  if (existing) {
    // Re-connect a previously disabled property — the Channex property still exists.
    const { error } = await service
      .from("channex_connections")
      .update({ status: "setup", sync_error: null })
      .eq("property_id", propertyId);
    if (error) return fail("error", "We couldn't reconnect that property. Please try again.");
    return ensureGlobalWebhook();
  }

  // Create the property on the Channex side — INR, IST, 500-day state window
  // (matches the full-sync horizon). Modification/cancellation availability
  // auto-updates stay OFF: StayDocs pushes authoritative availability itself.
  let channexPropertyId: string;
  try {
    const res = await channex.createProperty({
      title: property.name,
      currency: "INR",
      timezone: "Asia/Kolkata",
      country: "IN",
      property_type: "hotel",
      settings: {
        state_length: 500,
        min_stay_type: "both",
        allow_availability_autoupdate_on_modification: false,
        allow_availability_autoupdate_on_cancellation: false,
      },
    });
    channexPropertyId = res.data.id;
  } catch {
    return fail("error", "We couldn't set up instant sync right now. Please try again.");
  }

  const { error: insertError } = await service.from("channex_connections").insert({
    property_id: propertyId,
    channex_property_id: channexPropertyId,
    status: "setup",
  });
  if (insertError) {
    return fail("error", "We couldn't finish setting up instant sync. Please try again.");
  }

  return ensureGlobalWebhook();
}

function quotaCopy(tier: PlanTier): string {
  const limit = TIER_LIMITS[tier].instantSyncProperties;
  if (limit === 0) return "Instant sync is a Pro feature. Upgrade to sync this property in seconds.";
  if (tier === "pro") return "Your plan includes instant sync for 1 property. Upgrade to Max to sync more.";
  return `Your plan syncs up to ${limit} properties instantly. Turn one off to add another.`;
}

// ── Room type groups ──────────────────────────────────────────────────────────

const roomGroupSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().trim().min(1, "Give this room group a name.").max(255),
  roomIds: z.array(z.string().uuid()).min(1, "Pick at least one room."),
  occupancy: z.number().int().min(1).max(16),
  baseRate: z
    .number()
    .positive("Enter the nightly price for this room group.")
    .max(1_000_000, "That price looks too high — check it."),
});

export type RoomGroupInput = z.infer<typeof roomGroupSchema>;

/**
 * One bookable category: name + member rooms + occupancy + nightly base rate →
 * a Channex room type and its single "Standard Rate" plan, saved into
 * channex_room_types. A room can belong to only one group (a room in two groups
 * would be sold twice). Ends with a best-effort full sync so real availability
 * and the base rate land immediately.
 */
export async function createRoomTypeGroup(input: RoomGroupInput): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();

  const parsed = roomGroupSchema.safeParse(input);
  if (!parsed.success) {
    return fail("validation", parsed.error.issues[0]?.message ?? "Check the details.");
  }
  const data = parsed.data;

  const supabase = await getServerClient();

  // Member rooms must be the owner's and all in the stated property.
  const { data: rooms } = await supabase
    .from("rooms")
    .select("id,property_id")
    .in("id", data.roomIds);
  if (!rooms || rooms.length !== data.roomIds.length) {
    return fail("validation", "We couldn't find those rooms on your account.");
  }
  if (rooms.some((r) => r.property_id !== data.propertyId)) {
    return fail("validation", "Pick rooms from one property.");
  }

  const conn = await ownedConnection(supabase, data.propertyId);
  if (!conn) return fail("not_connected", "Turn on instant sync for this property first.");

  // No room may sit in two groups — it would be sold twice.
  const { data: existingTypes } = await supabase
    .from("channex_room_types")
    .select("room_ids")
    .eq("property_id", data.propertyId);
  const taken = new Set((existingTypes ?? []).flatMap((t) => t.room_ids));
  if (data.roomIds.some((id) => taken.has(id))) {
    return fail("validation", "One of those rooms is already in another room group.");
  }

  // Channex side: room type, then its one rate plan (per docs/07 §2 shapes).
  let roomTypeId: string;
  let ratePlanId: string;
  try {
    const rt = await channex.createRoomType({
      property_id: conn.channex_property_id,
      title: data.name,
      count_of_rooms: data.roomIds.length,
      occ_adults: data.occupancy,
      occ_children: 0,
      occ_infants: 0,
      default_occupancy: data.occupancy,
      room_kind: "room",
    });
    roomTypeId = rt.data.id;
    const rp = await channex.createRatePlan({
      title: "Standard Rate",
      property_id: conn.channex_property_id,
      room_type_id: roomTypeId,
      options: [{ occupancy: data.occupancy, is_primary: true, rate: 0 }],
      currency: "INR",
      sell_mode: "per_room",
      rate_mode: "manual",
    });
    ratePlanId = rp.data.id;
  } catch {
    return fail("error", "We couldn't create that room group right now. Please try again.");
  }

  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return fail("error", "Instant sync isn't set up on the server yet.");
  }
  const { error } = await service.from("channex_room_types").insert({
    property_id: data.propertyId,
    name: data.name,
    room_ids: data.roomIds,
    occupancy: data.occupancy,
    base_rate: data.baseRate,
    channex_room_type_id: roomTypeId,
    channex_rate_plan_id: ratePlanId,
  });
  if (error) return fail("error", "We couldn't save that room group. Please try again.");

  // First usable state → push the full 500-day picture (docs/07 §3.1 step 6).
  // Best-effort: the nightly resync and the owner's Resync button self-heal.
  try {
    await fullSync(data.propertyId, service);
  } catch {
    // Availability lands on the next resync; the group itself was saved.
  }

  return { ok: true };
}

// ── OTA activation + the coexistence guard ────────────────────────────────────

/**
 * Turn an OTA on for instant sync. THE GUARD (docs/07 §4): if this property
 * already syncs that OTA by calendar link, refuse and offer the switchover —
 * both engines on one OTA would ingest every booking twice.
 */
export async function activateOtaChannel(
  propertyId: string,
  otaType: string,
): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();
  if (!isOtaType(otaType)) return fail("validation", "Pick a site to sync.");

  const supabase = await getServerClient();
  const conn = await ownedConnection(supabase, propertyId);
  if (!conn) return fail("not_connected", "Turn on instant sync for this property first.");

  if ((conn.active_channel_types ?? []).includes(otaType)) return { ok: true }; // idempotent

  // Guard, direction 1: an existing calendar-link channel for this (property, OTA)
  // — ANY such channel, auto-sync on or off, since "sync now" is always a tap
  // away. There can be several (one feed per room) — the switchover retires all.
  const { data: icalChannels } = await supabase
    .from("channels")
    .select("id")
    .eq("property_id", propertyId)
    .eq("channel_type", otaType)
    .eq("sync_method", "ical");
  if (icalChannels && icalChannels.length > 0) {
    return fail(
      "ical_active",
      `This property already syncs ${OTA_META[otaType].label} by calendar link. Switch it to instant sync?`,
      icalChannels[0].id,
    );
  }

  return recordOtaActive(propertyId, conn, otaType);
}

/**
 * The switchover: calendar link → instant sync for one OTA (docs/07 §4 item 1).
 * Marks the iCal channel auto_sync_enabled=false + sync_method='channex' and
 * records the OTA in active_channel_types. NO booking rows are modified — the
 * switched channel row (sync_method='channex') is itself the durable flag CX4's
 * ingest reads to adopt that OTA's previously imported bookings (matching them
 * by property + source + exact dates against their iCal `channelType:uid` keys).
 */
export async function switchOtaToChannex(channelId: string): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();

  const supabase = await getServerClient();
  const { data: channel } = await supabase
    .from("channels")
    .select("*")
    .eq("id", channelId)
    .maybeSingle();
  if (!channel) return authFail();
  const row = channel as ChannelRow;

  const ota = row.channel_type;
  if (!isOtaType(ota)) {
    return fail("validation", "That connection can't use instant sync.");
  }
  if (row.sync_method === "channex") return { ok: true }; // idempotent

  const conn = await ownedConnection(supabase, row.property_id);
  if (!conn) return fail("not_connected", "Turn on instant sync for this property first.");

  // Retire EVERY calendar link for this (property, OTA) FIRST — an owner can
  // have one feed per room; leaving any of them pulling would break the
  // invariant. RLS-scoped update. Then record the OTA as instant — if that
  // second write fails the OTA is simply paused, never doubled.
  const { error: channelError } = await supabase
    .from("channels")
    .update({ auto_sync_enabled: false, sync_method: "channex" })
    .eq("property_id", row.property_id)
    .eq("channel_type", ota)
    .eq("sync_method", "ical");
  if (channelError) return fail("error", "We couldn't switch that over. Please try again.");

  return recordOtaActive(row.property_id, conn, ota);
}

/** Append the OTA to active_channel_types (service-role — server-only column). */
async function recordOtaActive(
  propertyId: string,
  conn: ConnectionRow,
  ota: OtaType,
): Promise<ChannexActionResult> {
  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return fail("error", "Instant sync isn't set up on the server yet.");
  }
  const next = [...new Set([...(conn.active_channel_types ?? []), ota as BookingSource])];
  const { error } = await service
    .from("channex_connections")
    .update({ active_channel_types: next, status: "active" })
    .eq("property_id", propertyId);
  if (error) return fail("error", "We couldn't turn that on. Please try again.");
  return { ok: true };
}

// ── Disconnect / resync ───────────────────────────────────────────────────────

/**
 * Turn instant sync off for a property. The connection row is kept (status
 * 'disabled') so the Channex-side mapping survives a re-connect. Channels that
 * were switched over revert to calendar links but stay PAUSED — the owner
 * re-enables each one deliberately; nothing starts double-importing by itself.
 */
export async function disconnectProperty(propertyId: string): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();

  const supabase = await getServerClient();
  const conn = await ownedConnection(supabase, propertyId);
  if (!conn) return { ok: true }; // already off — idempotent

  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return fail("error", "Instant sync isn't set up on the server yet.");
  }
  const { error } = await service
    .from("channex_connections")
    .update({ status: "disabled", active_channel_types: [] })
    .eq("property_id", propertyId);
  if (error) return fail("error", "We couldn't turn that off. Please try again.");

  // Switched channels become paused calendar links again (auto-sync stays off).
  await supabase
    .from("channels")
    .update({ sync_method: "ical" })
    .eq("property_id", propertyId)
    .eq("sync_method", "channex");

  return { ok: true };
}

/** The owner's "Resync" button — pushes the full 500-day state (2 calls). */
export async function triggerFullSync(propertyId: string): Promise<ChannexActionResult> {
  if (!channexEnabled()) return disabledFail();
  const user = await getCurrentUser();
  if (!user) return authFail();

  const supabase = await getServerClient();
  const conn = await ownedConnection(supabase, propertyId);
  if (!conn) return fail("not_connected", "Turn on instant sync for this property first.");

  try {
    await fullSync(propertyId);
    return { ok: true };
  } catch (cause) {
    if (cause instanceof ChannexError && cause.code === "no_room_types") {
      return fail("validation", "Create a room group first, then resync.");
    }
    return fail("error", "We couldn't refresh everything right now. Please try again.");
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The property's live connection, only if the signed-in user owns it (RLS). */
async function ownedConnection(
  supabase: Awaited<ReturnType<typeof getServerClient>>,
  propertyId: string,
): Promise<ConnectionRow | null> {
  const { data } = await supabase
    .from("channex_connections")
    .select("*")
    .eq("property_id", propertyId)
    .maybeSingle();
  const conn = (data as ConnectionRow) ?? null;
  return conn && conn.status !== "disabled" ? conn : null;
}

/**
 * Register the ONE global webhook (09 CX3 step 5) — idempotent check-then-create
 * keyed on callback_url + is_global. Booking events arrive here from every
 * property; CX4 builds the receiving route.
 */
async function ensureGlobalWebhook(): Promise<ChannexActionResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  const secret = process.env.CHANNEX_WEBHOOK_SECRET;
  if (!appUrl || !secret) {
    return fail("error", "Almost done — instant updates aren't set up on the server yet.");
  }
  const callbackUrl = `${appUrl}/api/channex/webhook`;

  try {
    const { data: hooks } = await channex.getWebhooks();
    const exists = (hooks ?? []).some(
      (w) => w.attributes?.is_global === true && w.attributes?.callback_url === callbackUrl,
    );
    if (!exists) {
      await channex.createWebhook({
        callback_url: callbackUrl,
        event_mask:
          "booking;booking_unmapped_room;booking_unmapped_rate;non_acked_booking;sync_error;ari",
        property_id: null,
        is_global: true,
        is_active: true,
        send_data: true,
        headers: { "X-Staydocs-Channex-Secret": secret },
      });
    }
    return { ok: true };
  } catch {
    // The connection row exists, so tapping connect again retries just this step.
    return fail("error", "Almost done — we couldn't finish setup. Tap connect again to finish.");
  }
}
