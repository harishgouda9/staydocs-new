"use client";

/**
 * Channels data (CS1) — rooms (with their generic export token), connected
 * channels, and OPEN sync conflicts. Real data (RLS-scoped) when signed in; demo
 * mode never touches these tables (docs/05 §8) so it returns an empty, soft state.
 */
import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/demo-mode";
import { useActivePropertyId } from "@/components/providers/ActivePropertyProvider";
import { channelKeys } from "./keys";
import type { Database } from "@/lib/database.types";

export type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

export interface RoomLite {
  id: string;
  name: string;
  ical_export_token: string;
}

export interface ConflictRow {
  id: string;
  channel_id: string | null;
  room_id: string | null;
  incoming_uid: string | null;
  incoming_check_in: string | null;
  incoming_check_out: string | null;
  status: string;
}

export interface ChannelsData {
  demo: boolean;
  rooms: RoomLite[];
  channels: ChannelRow[];
  conflicts: ConflictRow[];
}

export { channelKeys } from "./keys";

async function fetchChannelsData(propertyId: string): Promise<ChannelsData> {
  if (isDemoMode()) return { demo: true, rooms: [], channels: [], conflicts: [] };

  const supabase = getBrowserClient();
  // Every read is scoped to the property in view (docs/12 P3 Layer 1) — RLS limits
  // rows to the owner, this narrows them to ONE of the owner's properties.
  const [roomsRes, channelsRes, conflictsRes] = await Promise.all([
    supabase
      .from("rooms")
      .select("id,name,ical_export_token")
      .eq("property_id", propertyId)
      .order("name"),
    supabase.from("channels").select("*").eq("property_id", propertyId).order("created_at"),
    supabase
      .from("sync_conflicts")
      .select("id,channel_id,room_id,incoming_uid,incoming_check_in,incoming_check_out,status")
      .eq("property_id", propertyId)
      .eq("status", "open")
      .order("created_at", { ascending: false }),
  ]);

  if (roomsRes.error) throw roomsRes.error;
  if (channelsRes.error) throw channelsRes.error;
  if (conflictsRes.error) throw conflictsRes.error;

  return {
    demo: false,
    rooms: (roomsRes.data ?? []) as RoomLite[],
    channels: (channelsRes.data ?? []) as ChannelRow[],
    conflicts: (conflictsRes.data ?? []) as ConflictRow[],
  };
}

export function useChannelsData() {
  const propertyId = useActivePropertyId();
  const query = useQuery({
    queryKey: channelKeys.forProperty(propertyId),
    queryFn: () => fetchChannelsData(propertyId as string),
    enabled: propertyId !== null,
  });
  return { ...query, isLoading: query.isLoading || propertyId === null };
}
