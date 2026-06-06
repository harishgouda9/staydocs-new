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
import { OTA_TYPES, buildRoomMapping, type ChannelMode } from "@/lib/ical/channels";
import { syncChannel, type SyncResult } from "@/lib/ical/sync";
import type { Database } from "@/lib/database.types";

type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

export type ChannelActionResult =
  | { ok: true; channelId: string; sync?: SyncResult }
  | { ok: false; friendly: string };

const connectSchema = z.object({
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

  // The owner's property (rooms chain up to it). RLS scopes this to the user.
  const { data: rooms } = await supabase.from("rooms").select("id,property_id").in("id", data.roomIds);
  if (!rooms || rooms.length !== data.roomIds.length) {
    return { ok: false, friendly: "We couldn't find those rooms on your account." };
  }
  const propertyId = rooms[0].property_id;
  if (rooms.some((r) => r.property_id !== propertyId)) {
    return { ok: false, friendly: "Map this calendar to rooms in one property." };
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
  const sync = await runSync(channel);
  return { ok: true, channelId, sync };
}

/** Toggle auto-sync on/off for a channel. */
export async function setChannelAutoSync(channelId: string, enabled: boolean): Promise<ChannelActionResult> {
  const channel = await authorizeChannel(channelId);
  if (!channel) return authFail();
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
