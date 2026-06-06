"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, DoorOpen, Plus, RefreshCw } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase";
import {
  channelKeys,
  useChannelsData,
  type ChannelRow,
  type RoomLite,
} from "@/lib/hooks/useChannels";
import {
  setChannelAutoSync,
  disconnectChannel,
  rotateChannelExportToken,
  rotateRoomExportToken,
  syncChannelNow,
  type ChannelActionResult,
} from "@/lib/actions/channels";
import { ChannelCard } from "./ChannelCard";
import { ExportLinkCard } from "./ExportLinkCard";
import { SyncConflictCard } from "./SyncConflictCard";
import { ConnectChannelFlow } from "./ConnectChannelFlow";

type BusyKey = { id: string; action: "sync" | "toggle" | "disconnect" | "rotate" | "resolve" | "room-rotate" } | null;

/**
 * Channels (CS1, 03-APP-FLOW Flow F) — bring OTA bookings IN (import) and share
 * your calendar OUT (export), both directions guided. A sub-screen: it pushes
 * over the tabs (the nav hides for /settings/channels).
 */
export function ChannelsScreen() {
  const { data, isLoading, isError, refetch } = useChannelsData();
  const queryClient = useQueryClient();
  const [origin, setOrigin] = useState("");
  const [connectOpen, setConnectOpen] = useState(false);
  const [busy, setBusy] = useState<BusyKey>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: channelKeys.all });
  }

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  function summarizeSync(result: ChannelActionResult) {
    if (!result.ok) return showFlash(result.friendly);
    const s = result.sync;
    if (!s) return showFlash("Connected. Sync runs once it's set up on the server.");
    const parts = [`${s.imported} brought in`];
    if (s.updated) parts.push(`${s.updated} updated`);
    if (s.conflicts) parts.push(`${s.conflicts} need${s.conflicts === 1 ? "s" : ""} attention`);
    showFlash(parts.join(" · "));
  }

  async function onSyncNow(id: string) {
    setBusy({ id, action: "sync" });
    const r = await syncChannelNow(id);
    setBusy(null);
    await invalidate();
    summarizeSync(r);
  }

  async function onToggleAuto(id: string, enabled: boolean) {
    setBusy({ id, action: "toggle" });
    await setChannelAutoSync(id, enabled);
    setBusy(null);
    await invalidate();
  }

  async function onDisconnect(id: string) {
    setBusy({ id, action: "disconnect" });
    await disconnectChannel(id);
    setBusy(null);
    await invalidate();
    showFlash("Disconnected.");
  }

  async function onRotateChannel(id: string) {
    setBusy({ id, action: "rotate" });
    await rotateChannelExportToken(id);
    setBusy(null);
    await invalidate();
    showFlash("New link ready — re-paste it into that site.");
  }

  async function onRotateRoom(id: string) {
    setBusy({ id, action: "room-rotate" });
    await rotateRoomExportToken(id);
    setBusy(null);
    await invalidate();
    showFlash("New link ready — re-paste it where you shared it.");
  }

  async function onResolveConflict(id: string) {
    setBusy({ id, action: "resolve" });
    await getBrowserClient().from("sync_conflicts").update({ status: "resolved" }).eq("id", id);
    setBusy(null);
    await invalidate();
  }

  return (
    <main className="flex flex-col gap-6 px-6 py-7">
      <header className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
        >
          <ArrowLeft size={20} strokeWidth={1.75} />
        </Link>
        <div>
          <h1 className="text-[22px] font-semibold text-ink">Keep your calendars in sync</h1>
          <p className="mt-0.5 text-[13px] text-ink-2">Bring online bookings in, and share your dates back out.</p>
        </div>
      </header>

      {flash && (
        <div className="rounded-card border border-hairline bg-sage-bg px-4 py-3 text-[13px] text-ink">{flash}</div>
      )}

      {isLoading && <Skeleton />}

      {isError && (
        <RetryCard onRetry={() => refetch()} />
      )}

      {data?.demo && <DemoNotice />}

      {data && !data.demo && data.rooms.length === 0 && <NoRooms />}

      {data && !data.demo && data.rooms.length > 0 && (
        <>
          {/* Open import conflicts (Flow F Part 1) */}
          {data.conflicts.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-[15px] font-semibold text-ink">Needs your attention</h2>
              {data.conflicts.map((c) => {
                const channel = data.channels.find((ch) => ch.id === c.channel_id);
                const room = data.rooms.find((r) => r.id === c.room_id);
                return (
                  <SyncConflictCard
                    key={c.id}
                    conflict={c}
                    channelType={channel?.channel_type}
                    roomName={room?.name}
                    resolving={busy?.id === c.id && busy.action === "resolve"}
                    onResolve={onResolveConflict}
                  />
                );
              })}
            </section>
          )}

          {/* Import — connected sites */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink">Bring bookings in</h2>
              <button
                type="button"
                onClick={() => setConnectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-3 py-2 text-[13px] font-medium text-surface hover:bg-ink/90"
              >
                <Plus size={15} strokeWidth={1.75} />
                Connect a site
              </button>
            </div>

            {data.channels.length === 0 ? (
              <p className="rounded-card border border-dashed border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-2">
                No sites connected yet. Connect Airbnb, Booking.com, Agoda, or MakeMyTrip to pull their bookings
                onto your calendar.
              </p>
            ) : (
              data.channels.map((channel) => (
                <ChannelCard
                  key={channel.id}
                  channel={channel}
                  rooms={data.rooms}
                  exportUrl={channelExportUrl(origin, channel)}
                  busy={{
                    syncing: busy?.id === channel.id && busy.action === "sync",
                    toggling: busy?.id === channel.id && busy.action === "toggle",
                    disconnecting: busy?.id === channel.id && busy.action === "disconnect",
                    rotating: busy?.id === channel.id && busy.action === "rotate",
                  }}
                  onSyncNow={() => onSyncNow(channel.id)}
                  onToggleAuto={(enabled) => onToggleAuto(channel.id, enabled)}
                  onDisconnect={() => onDisconnect(channel.id)}
                  onRotate={() => onRotateChannel(channel.id)}
                />
              ))
            )}
          </section>

          {/* Export — per-room links */}
          <section className="space-y-3">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Share your calendar</h2>
              <p className="mt-0.5 text-[13px] text-ink-2">
                Paste a room&apos;s link into a booking site so it blocks these dates automatically.
              </p>
            </div>
            {data.rooms.map((room) => (
              <div key={room.id} className="space-y-2">
                <p className="text-[13px] font-medium text-ink">{room.name}</p>
                <ExportLinkCard
                  url={roomExportUrl(origin, room)}
                  onRotate={() => onRotateRoom(room.id)}
                  rotating={busy?.id === room.id && busy.action === "room-rotate"}
                />
              </div>
            ))}
          </section>
        </>
      )}

      <ConnectChannelFlow
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        rooms={data?.rooms ?? []}
        onConnected={(r) => {
          invalidate();
          summarizeSync(r);
        }}
      />
    </main>
  );
}

function channelExportUrl(origin: string, channel: ChannelRow): string {
  return `${origin}/api/ical/export/${channel.export_token}.ics`;
}

function roomExportUrl(origin: string, room: RoomLite): string {
  return `${origin}/api/ical/export/${room.ical_export_token}.ics`;
}

function Skeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-card bg-surface-muted" />
      ))}
    </div>
  );
}

function RetryCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-5 text-center">
      <p className="text-[14px] text-ink-2">We couldn&apos;t load your channels.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
      >
        <RefreshCw size={15} strokeWidth={1.75} />
        Try again
      </button>
    </div>
  );
}

function DemoNotice() {
  return (
    <div className="rounded-card border border-hairline bg-surface px-5 py-8 text-center">
      <p className="text-[15px] font-medium text-ink">Sign in to connect your calendars</p>
      <p className="mt-1.5 text-[13px] text-ink-2">
        Two-way calendar sync works on a real account so your bookings stay protected.
      </p>
      <Link
        href="/signup"
        className="mt-4 inline-flex h-input items-center justify-center rounded-pill bg-ink px-5 text-[14px] font-medium text-surface hover:bg-ink/90"
      >
        Create an account
      </Link>
    </div>
  );
}

function NoRooms() {
  return (
    <div className="rounded-card border border-hairline bg-surface px-5 py-10 text-center">
      <DoorOpen size={26} strokeWidth={1.75} className="mx-auto text-ink-3" />
      <p className="mt-3 text-[15px] font-medium text-ink">Add a room first</p>
      <p className="mt-1 text-[13px] text-ink-2">You&apos;ll be able to connect online calendars once you have a room.</p>
    </div>
  );
}
