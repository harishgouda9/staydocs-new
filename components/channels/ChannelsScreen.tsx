"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, DoorOpen, RefreshCw } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase";
import { channelKeys, useChannelsData, type ChannelRow, type RoomLite } from "@/lib/hooks/useChannels";
import { SyncConflictCard } from "./SyncConflictCard";
import { CalendarLinkSection } from "./CalendarLinkSection";
import { InstantSyncHero, useInstantSyncHero } from "./InstantSyncHero";

/**
 * Channels (CS1 + CX3, reordered by docs/12 P4) — instant sync is the HERO at the
 * top; the calendar link is a collapsed secondary section below it. Owner language
 * only: "updates in seconds" vs "updates every 30 minutes to a few hours".
 *
 * Channels switched to instant sync leave the calendar-link list — they're shown
 * (and guarded) in the hero instead. Everything on this screen is scoped to the
 * ACTIVE property (docs/12 P3). Demo mode renders both sections from seeded
 * fixtures with zero network.
 */
export function ChannelsScreen() {
  const { data, isLoading, isError, refetch } = useChannelsData();
  const { kind: heroKind } = useInstantSyncHero();
  const queryClient = useQueryClient();
  const [origin, setOrigin] = useState("");
  const [busyConflict, setBusyConflict] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);

  const demo = data?.demo ?? false;
  const rooms: RoomLite[] = demo ? DEMO_ROOMS : (data?.rooms ?? []);
  // Switched channels (sync_method 'channex') live in the instant-sync hero.
  const allChannels: ChannelRow[] = demo ? demoChannels() : (data?.channels ?? []);
  const calendarChannels: ChannelRow[] = allChannels.filter((c) => c.sync_method !== "channex");
  const conflicts = demo ? [] : (data?.conflicts ?? []);

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  function demoBlock() {
    showFlash("This is a demo — create an account to connect your own sites.");
  }

  async function onResolveConflict(id: string) {
    if (demo) return demoBlock();
    setBusyConflict(id);
    await getBrowserClient().from("sync_conflicts").update({ status: "resolved" }).eq("id", id);
    setBusyConflict(null);
    await queryClient.invalidateQueries({ queryKey: channelKeys.all });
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

      {isError && <RetryCard onRetry={() => refetch()} />}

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
                    resolving={busyConflict === c.id}
                    onResolve={onResolveConflict}
                  />
                );
              })}
            </section>
          )}

          {/* Hero — instant sync first (docs/12 P4) */}
          <InstantSyncHero demo={demo} channels={allChannels} rooms={rooms} onFlash={showFlash} />

          {/* Secondary — the free calendar-link fallback, collapsed unless it's the
              only way to sync (hero hidden means the feature is off here). */}
          <CalendarLinkSection
            demo={demo}
            rooms={rooms}
            channels={calendarChannels}
            origin={origin}
            defaultOpen={heroKind === "hidden"}
            onFlash={showFlash}
            onDemoBlock={demoBlock}
          />

          {demo && <DemoNotice />}
        </>
      )}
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
