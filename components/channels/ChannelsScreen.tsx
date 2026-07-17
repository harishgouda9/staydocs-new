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
import { InstantSyncSection } from "./InstantSyncSection";

type BusyKey = { id: string; action: "sync" | "toggle" | "disconnect" | "rotate" | "resolve" | "room-rotate" } | null;

/**
 * Channels (CS1 + CX3) — a two-section list: "Calendar link" (the existing iCal
 * UI, behavior untouched) and "Instant sync" (Channex, new). Owner language
 * only: "updates every 30 minutes" vs "updates in seconds". Channels switched
 * to instant sync leave the calendar-link list — they're shown (and guarded)
 * in the instant-sync section instead. Demo mode renders BOTH sections from
 * seeded fixtures with zero network.
 */
export function ChannelsScreen() {
  const { data, isLoading, isError, refetch } = useChannelsData();
  const queryClient = useQueryClient();
  const [origin, setOrigin] = useState("");
  const [connectOpen, setConnectOpen] = useState(false);
  const [busy, setBusy] = useState<BusyKey>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);

  const demo = data?.demo ?? false;
  const rooms: RoomLite[] = demo ? DEMO_ROOMS : (data?.rooms ?? []);
  // Switched channels (sync_method 'channex') live in the instant-sync section.
  const calendarChannels: ChannelRow[] = demo
    ? demoChannels()
    : (data?.channels ?? []).filter((c) => c.sync_method !== "channex");
  const allChannels: ChannelRow[] = demo ? demoChannels() : (data?.channels ?? []);
  const conflicts = demo ? [] : (data?.conflicts ?? []);

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: channelKeys.all });
  }

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  function demoBlock() {
    showFlash("This is a demo — create an account to connect your own sites.");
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
    if (demo) return demoBlock();
    setBusy({ id, action: "sync" });
    const r = await syncChannelNow(id);
    setBusy(null);
    await invalidate();
    summarizeSync(r);
  }

  async function onToggleAuto(id: string, enabled: boolean) {
    if (demo) return demoBlock();
    setBusy({ id, action: "toggle" });
    const r = await setChannelAutoSync(id, enabled);
    setBusy(null);
    await invalidate();
    if (!r.ok) showFlash(r.friendly);
  }

  async function onDisconnect(id: string) {
    if (demo) return demoBlock();
    setBusy({ id, action: "disconnect" });
    await disconnectChannel(id);
    setBusy(null);
    await invalidate();
    showFlash("Disconnected.");
  }

  async function onRotateChannel(id: string) {
    if (demo) return demoBlock();
    setBusy({ id, action: "rotate" });
    await rotateChannelExportToken(id);
    setBusy(null);
    await invalidate();
    showFlash("New link ready — re-paste it into that site.");
  }

  async function onRotateRoom(id: string) {
    if (demo) return demoBlock();
    setBusy({ id, action: "room-rotate" });
    await rotateRoomExportToken(id);
    setBusy(null);
    await invalidate();
    showFlash("New link ready — re-paste it where you shared it.");
  }

  async function onResolveConflict(id: string) {
    if (demo) return demoBlock();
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

      {data && !demo && rooms.length === 0 && <NoRooms />}

      {data && (demo || rooms.length > 0) && (
        <>
          {/* Open import conflicts (Flow F Part 1) */}
          {conflicts.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-[15px] font-semibold text-ink">Needs your attention</h2>
              {conflicts.map((c) => {
                const channel = allChannels.find((ch) => ch.id === c.channel_id);
                const room = rooms.find((r) => r.id === c.room_id);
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

          {/* Section 1 — Calendar link (existing iCal UI, behavior untouched) */}
          <section className="space-y-3">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Calendar link</h2>
              <p className="mt-0.5 text-[13px] text-ink-2">Updates every 30 minutes.</p>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-medium text-ink">Bring bookings in</h3>
              <button
                type="button"
                onClick={() => (demo ? demoBlock() : setConnectOpen(true))}
                className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-3 py-2 text-[13px] font-medium text-surface hover:bg-ink/90"
              >
                <Plus size={15} strokeWidth={1.75} />
                Connect a site
              </button>
            </div>

            {calendarChannels.length === 0 ? (
              <p className="rounded-card border border-dashed border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-2">
                No sites connected yet. Connect Airbnb, Booking.com, Agoda, or MakeMyTrip to pull their bookings
                onto your calendar.
              </p>
            ) : (
              calendarChannels.map((channel) => (
                <ChannelCard
                  key={channel.id}
                  channel={channel}
                  rooms={rooms}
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

            <div>
              <h3 className="text-[14px] font-medium text-ink">Share your calendar</h3>
              <p className="mt-0.5 text-[13px] text-ink-2">
                Paste a room&apos;s link into a booking site so it blocks these dates automatically.
              </p>
            </div>
            {rooms.map((room) => (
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

          {/* Section 2 — Instant sync (CX3, gated server-side by CHANNEX_ENABLED) */}
          <InstantSyncSection demo={demo} channels={allChannels} rooms={rooms} onFlash={showFlash} />

          {demo && <DemoNotice />}
        </>
      )}

      <ConnectChannelFlow
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        rooms={rooms}
        onConnected={(r) => {
          invalidate();
          summarizeSync(r);
        }}
      />
    </main>
  );
}

// ── Demo fixtures (Flow E) — match the demo store's rooms; zero network ───────

const DEMO_ROOMS: RoomLite[] = [
  { id: "demo-room-sea", name: "Sea View", ical_export_token: "demo-sea" },
  { id: "demo-room-garden", name: "Garden", ical_export_token: "demo-garden" },
];

/** One Airbnb calendar link (Booking.com runs on instant sync in the demo). */
function demoChannels(): ChannelRow[] {
  return [
    {
      id: "demo-channel-airbnb",
      property_id: "demo-property",
      channel_type: "airbnb",
      ical_url: "https://www.airbnb.com/calendar/ical/demo.ics",
      room_mapping: { mode: "room", room_ids: ["demo-room-sea"] },
      export_token: "demo-export",
      last_synced_at: new Date(Date.now() - 20 * 60_000).toISOString(),
      sync_error: null,
      auto_sync_enabled: true,
      sync_method: "ical",
      created_at: new Date(Date.now() - 6 * 86_400_000).toISOString(),
    },
  ];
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
