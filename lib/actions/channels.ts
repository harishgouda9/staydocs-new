"use server";

/**
 * Channel (OTA) server actions (02-TRD §5B, 03-APP-FLOW Flow F). Connect / manage
 * / disconnect an OTA calendar, and rotate export tokens. Like the booking
 * actions, these never throw across the boundary — they return a serializable
 * result the client renders as friendly copy.
 *
 * Ownership: the channel/room is inserted/checked with the USER's RLS-scoped
 * client (so a user can only touch their own property). The actual sync writes
 * (imported bookings, sync_conflicts, notifications) run with the SERVICE-ROLE
 * client inside syncChannel, because those tables are server-insert only.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getCurrentUser, getServerClient, getServiceRoleClient } from "@/lib/supabase";
import { assertPropertyScope } from "@/lib/property-guard";
import { OTA_META, OTA_TYPES, buildRoomMapping, isOtaType, type ChannelMode } from "@/lib/ical/channels";
import { syncChannel, type SyncResult } from "@/lib/ical/sync";
import { propertyTier, icalChannelCapReached } from "@/lib/tiers";
import type { Database } from "@/lib/database.types";

type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

export type ChannelActionResult =
  | { ok: true; channelId: string; sync?: SyncResult }
  | { ok: false; friendly: string };

const connectSchema = z.object({
  /** Captured when the connect form opened (docs/12 P3 Layer 1). */
  propertyId: z.string().min(1, "Reopen the form and try again."),
  channelType: z.enum(OTA_TYPES),
  icalUrl: z.string().trim().url("Paste the full calendar link (it should start with http)."),
  mode: z.enum(["room", "room_type"]),
  roomIds: z.array(z.string().uuid()).min(1, "Pick at least one room to map this to."),
});

export type ConnectChannelInput = z.infer<typeof connectSchema>;

function authFail(): ChannelActionResult {
  return { ok: false, friendly: "Your session expired. Please sign in again." };
}

/** Connect an OTA feed, map it to room(s), and run the first sync. */
export async function connectChannel(input: ConnectChannelInput): Promise<ChannelActionResult> {
  const user = await getCurrentUser();
  if (!user) return authFail();

  const parsed = connectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, friendly: parsed.error.issues[0]?.message ?? "Check the details." };
  const data = parsed.data;

  const supabase = await getServerClient();
  const propertyId = data.propertyId;

  // LAYER 2 + LAYER 3 (docs/12 P3): every mapped room must belong to the property
  // this connection is FOR. The property is declared by the form, never inferred
  // from the first room — inferring it is exactly how a calendar link ends up
  // writing another property's bookings. The DB trigger in 0009 is the backstop;
  // this check exists so the owner sees friendly copy instead of a raw error.
  const scope = await assertPropertyScope(supabase, { propertyId, roomIds: data.roomIds });
  if (!scope.ok) {
    return { ok: false, friendly: "Map this calendar to rooms in this property." };
  }

  // Coexistence guard, direction 2 (docs/07 §4, 09 CX3): one method per OTA per
  // property. If this property already syncs this OTA via instant sync (Channex),
  // adding a calendar link for it would ingest every booking twice.
  const { data: channexConn } = await supabase
    .from("channex_connections")
    .select("status,active_channel_types")
    .eq("property_id", propertyId)
    .maybeSingle();
  if (
    channexConn &&
    channexConn.status !== "disabled" &&
    (channexConn.active_channel_types ?? []).includes(data.channelType)
  ) {
    return {
      ok: false,
      friendly: `This property already syncs ${OTA_META[data.channelType].label} instantly. Turn off instant sync for it first to use a calendar link.`,
    };
  }

  // Free-plan cap: one calendar link per property (pro/max unlimited).
  const tier = await propertyTier(supabase, propertyId);
  const { count } = await supabase
    .from("channels")
    .select("id", { count: "exact", head: true })
    .eq("property_id", propertyId);
  if (icalChannelCapReached(count ?? 0, tier)) {
    return {
      ok: false,
      friendly: "The free plan connects one calendar link for this property. Upgrade to connect more.",
    };
  }

  const mapping = buildRoomMapping(data.mode as ChannelMode, data.roomIds);
  const { data: inserted, error } = await supabase
    .from("channels")
    .insert({
      property_id: propertyId,
      channel_type: data.channelType,
      ical_url: data.icalUrl,
      room_mapping: { ...mapping } as Record<string, unknown>,
    })
    .select("*")
    .single();

  if (error || !inserted) {
    return { ok: false, friendly: "We couldn't save that connection. Please try again." };
  }

  // First sync with the service-role client (writes conflicts/notifications).
  const sync = await runSync(inserted as ChannelRow);
  return { ok: true, channelId: inserted.id, sync };
}

/** Re-run a channel's sync now (the "sync now" button + the per-channel route). */
export async function syncChannelNow(channelId: string): Promise<ChannelActionResult> {
  const channel = await authorizeChannel(channelId);
  if (!channel) return authFail();
  // Coexistence guard: a channel switched to instant sync must never be pulled
  // by calendar link again — that would ingest its bookings twice (docs/07 §4).
  if (channel.sync_method === "channex") {
    return { ok: false, friendly: friendlySwitched(channel.channel_type) };
  }
  const sync = await runSync(channel);
  return { ok: true, channelId, sync };
}

export type ManualSyncResult =
  | { ok: true; channels: number; imported: number; updated: number; conflicts: number }
  | { ok: false; reason: "auth" | "no_channels" | "error"; friendly: string };

/**
 * Sync ALL of the signed-in owner's channels now — the Today top-bar "sync"
 * button. Manual, so it pulls every channel regardless of auto_sync_enabled.
 *
 * The channel list is read with the USER's RLS-scoped client, so we can only ever
 * sync our own property's channels; the actual writes (imported bookings,
 * conflicts, notifications) run with the service-role client inside syncChannel,
 * exactly like syncChannelNow. `no_channels` maps the UI to "connect a channel
 * first to sync" — the same copy the button shows when the route isn't there yet.
 */
export async function syncMyChannels(): Promise<ManualSyncResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: "auth", friendly: "Your session expired. Please sign in again." };

  const supabase = await getServerClient();
  const { data: channels, error } = await supabase.from("channels").select("*");
  if (error) return { ok: false, reason: "error", friendly: "We couldn't sync right now. Please try again." };
  if (!channels || channels.length === 0) {
    return { ok: false, reason: "no_channels", friendly: "Connect a channel first to sync." };
  }

  let service;
  try {
    service = getServiceRoleClient();
  } catch {
    return { ok: false, reason: "error", friendly: "Sync isn't available right now." };
  }

  let imported = 0;
  let updated = 0;
  let conflicts = 0;
  // Channels switched to instant sync are skipped — same invariant as above.
  const pullable = (channels as ChannelRow[]).filter((c) => c.sync_method !== "channex");
  for (const channel of pullable) {
    const r = await syncChannel(service, channel);
    imported += r.imported;
    updated += r.updated;
    conflicts += r.conflicts;
  }
  return { ok: true, channels: pullable.length, imported, updated, conflicts };
}

/** Toggle auto-sync on/off for a channel. */
export async function setChannelAutoSync(channelId: string, enabled: boolean): Promise<ChannelActionResult> {
  const channel = await authorizeChannel(channelId);
  if (!channel) return authFail();
  // Coexistence guard: re-enabling auto-pull on a channel that moved to instant
  // sync would run both engines on one OTA (docs/07 §4).
  if (enabled && channel.sync_method === "channex") {
    return { ok: false, friendly: friendlySwitched(channel.channel_type) };
  }
  const supabase = await getServerClient();
  const { error } = await supabase.from("channels").update({ auto_sync_enabled: enabled }).eq("id", channelId);
  if (error) return { ok: false, friendly: "We couldn't update that. Please try again." };
  return { ok: true, channelId };
}

/** Disconnect a channel. Imported bookings already on the calendar stay put. */
export async function disconnectChannel(channelId: string): Promise<ChannelActionResult> {
  const channel = await authorizeChannel(channelId);
  if (!channel) return authFail();
  const supabase = await getServerClient();
  const { error } = await supabase.from("channels").delete().eq("id", channelId);
  if (error) return { ok: false, friendly: "We couldn't disconnect that. Please try again." };
  return { ok: true, channelId };
}

/** Rotate a channel's PUBLIC export token (use if the link leaks). */
export async function rotateChannelExportToken(channelId: string): Promise<ChannelActionResult> {
  const channel = await authorizeChannel(channelId);
  if (!channel) return authFail();
  const supabase = await getServerClient();
  const { error } = await supabase
    .from("channels")
    .update({ export_token: randomBytes(16).toString("hex") })
    .eq("id", channelId);
  if (error) return { ok: false, friendly: "We couldn't refresh that link. Please try again." };
  return { ok: true, channelId };
}

/** Rotate a room's generic PUBLIC export token. */
export async function rotateRoomExportToken(roomId: string): Promise<{ ok: boolean; friendly?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, friendly: "Your session expired. Please sign in again." };
  const supabase = await getServerClient();
  // RLS ensures the user can only update their own room.
  const { error } = await supabase
    .from("rooms")
    .update({ ical_export_token: randomBytes(16).toString("hex") })
    .eq("id", roomId);
  if (error) return { ok: false, friendly: "We couldn't refresh that link. Please try again." };
  return { ok: true };
}

// ── helpers ───────────────────────────────────────────────────────────────────

/** Copy for a channel that has moved to instant sync (owner language only). */
function friendlySwitched(channelType: string): string {
  const label = isOtaType(channelType) ? OTA_META[channelType].label : "this site";
  return `${label} now updates instantly — the calendar link stays off so bookings never arrive twice.`;
}

/** Return the channel only if the signed-in user owns it (RLS does the gate). */
async function authorizeChannel(channelId: string): Promise<ChannelRow | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await getServerClient();
  const { data } = await supabase.from("channels").select("*").eq("id", channelId).maybeSingle();
  return (data as ChannelRow) ?? null;
}

async function runSync(channel: ChannelRow): Promise<SyncResult | undefined> {
  try {
    const service = getServiceRoleClient();
    return await syncChannel(service, channel);
  } catch {
    // Missing service-role env in this environment — connection still saved; the
    // owner can sync once it's configured. Don't fail the whole action.
    return undefined;
  }
}
