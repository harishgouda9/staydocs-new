"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus } from "lucide-react";
import { channelKeys, type ChannelRow, type RoomLite } from "@/lib/hooks/useChannels";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { icalChannelCapReached, TIER_LIMITS } from "@/lib/tiers";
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
import { ConnectChannelFlow } from "./ConnectChannelFlow";
import { CALENDAR_HELPER, CALENDAR_TITLE } from "./instantSyncCopy";
import { cn } from "@/lib/utils";

type BusyKey = { id: string; action: "sync" | "toggle" | "disconnect" | "rotate" | "room-rotate" } | null;

/** Remembers the open/closed choice for this browser session only (docs/12 P4). */
const OPEN_KEY = "staydocs.channels.calendarLinkOpen";

/**
 * Calendar link — the quiet free fallback (docs/12 P4). Collapsed by default under
 * a plain row with a sage-bg "Free" pill; expanded it is the CS1 UI unchanged
 * (connect cards, per-channel manage, room export links).
 *
 * It only starts collapsed when instant sync is actually on offer. With the hero
 * hidden this is the ONLY way to sync, so the screen must not open empty — the
 * caller passes defaultOpen.
 */
export function CalendarLinkSection({
  demo,
  rooms,
  channels,
  origin,
  defaultOpen = false,
  onFlash,
  onDemoBlock,
}: {
  demo: boolean;
  rooms: RoomLite[];
  /** Calendar-link channels only — switched ones live in the instant-sync hero. */
  channels: ChannelRow[];
  origin: string;
  defaultOpen?: boolean;
  onFlash: (msg: string) => void;
  onDemoBlock: () => void;
}) {
  const queryClient = useQueryClient();
  const { activeProperty } = useActiveProperty();
  const [open, setOpen] = useState(defaultOpen);
  const [connectOpen, setConnectOpen] = useState(false);
  const [busy, setBusy] = useState<BusyKey>(null);

  // Resolve the real open state AFTER mount: reading storage in the state
  // initializer would render differently on the server and break hydration. Re-runs
  // if defaultOpen flips — the hero resolves a beat later than this section does, so
  // "there is no hero" is not yet known on the first render.
  useEffect(() => {
    const stored = readOpen();
    setOpen(stored !== null ? stored : defaultOpen);
  }, [defaultOpen]);

  function toggle() {
    setOpen((o) => {
      writeOpen(!o);
      return !o;
    });
  }

  // Free plan: one calendar link per property. Read from THIS property's tier
  // (plans are per property — docs/12 P1), same predicate the connect action uses.
  const tier = activeProperty?.tier ?? "free";
  const capReached = icalChannelCapReached(channels.length, tier);

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: channelKeys.all });
  }

  function summarizeSync(result: ChannelActionResult) {
    if (!result.ok) return onFlash(result.friendly);
    const s = result.sync;
    if (!s) return onFlash("Connected. Sync runs once it's set up on the server.");
    const parts = [`${s.imported} brought in`];
    if (s.updated) parts.push(`${s.updated} updated`);
    if (s.conflicts) parts.push(`${s.conflicts} need${s.conflicts === 1 ? "s" : ""} attention`);
    onFlash(parts.join(" · "));
  }

  async function onSyncNow(id: string) {
    if (demo) return onDemoBlock();
    setBusy({ id, action: "sync" });
    const r = await syncChannelNow(id);
    setBusy(null);
    await invalidate();
    summarizeSync(r);
  }

  async function onToggleAuto(id: string, enabled: boolean) {
    if (demo) return onDemoBlock();
    setBusy({ id, action: "toggle" });
    const r = await setChannelAutoSync(id, enabled);
    setBusy(null);
    await invalidate();
    if (!r.ok) onFlash(r.friendly);
  }

  async function onDisconnect(id: string) {
    if (demo) return onDemoBlock();
    setBusy({ id, action: "disconnect" });
    await disconnectChannel(id);
    setBusy(null);
    await invalidate();
    onFlash("Disconnected.");
  }

  async function onRotateChannel(id: string) {
    if (demo) return onDemoBlock();
    setBusy({ id, action: "rotate" });
    await rotateChannelExportToken(id);
    setBusy(null);
    await invalidate();
    onFlash("New link ready — re-paste it into that site.");
  }

  async function onRotateRoom(id: string) {
    if (demo) return onDemoBlock();
    setBusy({ id, action: "room-rotate" });
    await rotateRoomExportToken(id);
    setBusy(null);
    await invalidate();
    onFlash("New link ready — re-paste it where you shared it.");
  }

  return (
    <section className="space-y-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-card border border-hairline bg-surface px-4 py-3.5 text-left hover:bg-surface-muted"
      >
        <span className="text-[15px] font-medium text-ink">{CALENDAR_TITLE}</span>
        <span className="rounded-pill bg-sage-bg px-2.5 py-1 text-[12px] font-medium text-sage">Free</span>
        <span className="flex-1" />
        <ChevronDown
          size={18}
          strokeWidth={1.75}
          className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <>
          <p className="text-[13px] text-ink-2">{CALENDAR_HELPER}</p>

          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-medium text-ink">Bring bookings in</h3>
            <button
              type="button"
              onClick={() => (demo ? onDemoBlock() : setConnectOpen(true))}
              className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-3 py-2 text-[13px] font-medium text-surface hover:bg-ink/90"
            >
              <Plus size={15} strokeWidth={1.75} />
              Connect a site
            </button>
          </div>

          {capReached && (
            <p className="rounded-card border border-amber-border bg-amber-tint px-4 py-3 text-[13px] text-ink">
              The free plan connects {TIER_LIMITS.free.icalChannels} calendar link for this property.
              Upgrade this property to connect more.
            </p>
          )}

          {channels.length === 0 ? (
            <p className="rounded-card border border-dashed border-hairline bg-surface px-4 py-6 text-center text-[13px] text-ink-2">
              No sites connected yet. Connect Airbnb, Booking.com, Agoda, or MakeMyTrip to pull their
              bookings onto your calendar.
            </p>
          ) : (
            channels.map((channel) => (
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
    </section>
  );
}

// ── session-scoped collapse memory ────────────────────────────────────────────

function readOpen(): boolean | null {
  try {
    const v = window.sessionStorage.getItem(OPEN_KEY);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}

function writeOpen(open: boolean): void {
  try {
    window.sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    // Private mode / storage disabled — the section simply forgets. Not worth surfacing.
  }
}

function channelExportUrl(origin: string, channel: ChannelRow): string {
  return `${origin}/api/ical/export/${channel.export_token}.ics`;
}

function roomExportUrl(origin: string, room: RoomLite): string {
  return `${origin}/api/ical/export/${room.ical_export_token}.ics`;
}
