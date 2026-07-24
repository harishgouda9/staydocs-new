"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RefreshCw, Zap } from "lucide-react";
import { SourceDot } from "./SourceDot";
import { AddRoomGroupFlow, SwitchToInstantConfirm } from "./InstantSyncFlows";
import {
  activateOtaChannel,
  disconnectProperty,
  triggerFullSync,
  type InstantSyncProperty,
} from "@/lib/actions/channex";
import { instantSyncKeys } from "@/lib/hooks/useInstantSync";
import { channelKeys, type ChannelRow, type RoomLite } from "@/lib/hooks/useChannels";
import { OTA_META, OTA_TYPES, syncedAgo, type OtaType } from "@/lib/ical/channels";
import { cn, formatINR } from "@/lib/utils";

type Busy = { key: string } | null;
type OtaMethod = "instant" | "calendar" | "none";

/**
 * The CONNECTED body of instant sync (CX3), rendered inside the hero card once the
 * property is on (docs/12 P4). Per-site method chips (Instant sync / Calendar link /
 * Not connected), room groups, resync, turn off — behavior unchanged from CX3.
 *
 * The hero (InstantSyncHero) owns everything before this point: the pitch, the free
 * upsell, and the "Turn on instant sync" CTA. This component only ever sees ONE
 * property — the active one — so a multi-property account never sees another
 * property's sync state on this screen.
 *
 * Owner language only: "updates in seconds" vs "updates every 30 minutes" — never
 * Channex / ARI / API / iCal.
 */
export function InstantSyncConnected({
  demo,
  property,
  channels,
  rooms,
  onFlash,
}: {
  demo: boolean;
  /** The active property, already known to have a live connection. */
  property: InstantSyncProperty;
  /** Calendar-link channels (for the per-OTA method chips). */
  channels: ChannelRow[];
  rooms: RoomLite[];
  onFlash: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<Busy>(null);
  const [groupOpen, setGroupOpen] = useState(false);
  const [switching, setSwitching] = useState<{ channelId: string; message: string } | null>(null);

  const conn = property.connection;

  function invalidate() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: instantSyncKeys.all }),
      queryClient.invalidateQueries({ queryKey: channelKeys.all }),
    ]);
  }

  function demoBlock() {
    onFlash("This is a demo — create an account to turn on instant sync for your own rooms.");
  }

  async function run(key: string, action: () => Promise<{ ok: boolean; friendly?: string }>) {
    if (demo) return demoBlock();
    setBusy({ key });
    const result = await action();
    setBusy(null);
    await invalidate();
    if (!result.ok && result.friendly) onFlash(result.friendly);
  }

  async function onTurnOnOta(ota: OtaType) {
    if (demo) return demoBlock();
    setBusy({ key: `ota-${ota}` });
    const result = await activateOtaChannel(property.id, ota);
    setBusy(null);
    if (result.ok) {
      await invalidate();
      onFlash(`${OTA_META[ota].label} now updates in seconds.`);
      return;
    }
    if (result.code === "ical_active" && result.channelId) {
      setSwitching({ channelId: result.channelId, message: result.friendly });
      return;
    }
    onFlash(result.friendly);
  }

  if (!conn) return null;

  return (
    <div className="space-y-3 rounded-card border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">{property.name}</p>
          <p className="mt-0.5 text-[12px] text-ink-3">{syncedAgo(conn.lastFullSyncAt)}</p>
        </div>
        <StatusChip status={conn.status} />
      </div>

      {conn.syncError && (
        <p className="rounded-pill bg-brick-tint px-3 py-2 text-[12px] text-brick">
          Some updates didn&apos;t go through. Resync to fix it.
        </p>
      )}

      {/* Per-OTA method chips + activation (the guard lives server-side). */}
      <div className="space-y-2">
        {OTA_TYPES.map((ota) => {
          const method = otaMethod(ota, property, channels);
          const key = `ota-${ota}`;
          return (
            <div key={ota} className="flex items-center gap-3 rounded-pill border border-hairline px-3.5 py-2.5">
              <SourceDot type={ota} />
              <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">
                {OTA_META[ota].label}
              </span>
              <MethodChip method={method} />
              {method !== "instant" && (
                <button
                  type="button"
                  disabled={busy?.key === key}
                  onClick={() => onTurnOnOta(ota)}
                  className="inline-flex items-center gap-1 rounded-pill border border-hairline px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
                >
                  {busy?.key === key ? (
                    <Loader2 size={13} strokeWidth={1.75} className="animate-spin" />
                  ) : (
                    <Zap size={13} strokeWidth={1.75} />
                  )}
                  {method === "calendar" ? "Switch" : "Turn on"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Room groups */}
      <div className="space-y-2">
        {property.roomTypes.length === 0 ? (
          <p className="rounded-card border border-dashed border-hairline px-4 py-4 text-center text-[13px] text-ink-2">
            Group your rooms so booking sites can sell them — start with one group.
          </p>
        ) : (
          property.roomTypes.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-pill bg-surface-muted px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-ink">{t.name}</p>
                <p className="text-[12px] text-ink-3">
                  {t.roomIds.length} {t.roomIds.length === 1 ? "room" : "rooms"} · sleeps {t.occupancy} ·{" "}
                  {formatINR(t.baseRate)}/night
                </p>
              </div>
              {!t.live && <span className="text-[12px] text-amber">finishing setup</span>}
            </div>
          ))
        )}
        <button
          type="button"
          onClick={() => (demo ? demoBlock() : setGroupOpen(true))}
          className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
        >
          <Plus size={15} strokeWidth={1.75} />
          Add a room group
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">
        <button
          type="button"
          disabled={busy?.key === "resync"}
          onClick={() =>
            run("resync", async () => {
              const r = await triggerFullSync(property.id);
              if (r.ok) onFlash("Everything re-synced.");
              return r;
            })
          }
          className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
        >
          {busy?.key === "resync" ? (
            <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
          ) : (
            <RefreshCw size={15} strokeWidth={1.75} />
          )}
          Resync everything
        </button>
        <button
          type="button"
          disabled={busy?.key === "off"}
          onClick={() => run("off", () => disconnectProperty(property.id))}
          className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-brick hover:bg-brick-tint disabled:opacity-50"
        >
          Turn off
        </button>
      </div>

      <AddRoomGroupFlow
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        propertyId={property.id}
        rooms={rooms}
        takenRoomIds={property.roomTypes.flatMap((t) => t.roomIds)}
        onCreated={() => {
          invalidate();
          onFlash("Room group saved — your rooms and prices are on their way out.");
        }}
      />

      <SwitchToInstantConfirm
        open={switching !== null}
        onClose={() => setSwitching(null)}
        channelId={switching?.channelId ?? null}
        message={switching?.message ?? ""}
        onSwitched={() => {
          invalidate();
          onFlash("Switched to instant sync. The calendar link is now off for that site.");
        }}
        onFailed={onFlash}
      />
    </div>
  );
}

// ── Bits ──────────────────────────────────────────────────────────────────────

function otaMethod(ota: OtaType, property: InstantSyncProperty, channels: ChannelRow[]): OtaMethod {
  if (property.connection?.activeOtas.includes(ota)) return "instant";
  const hasCalendarLink = channels.some(
    (c) => c.property_id === property.id && c.channel_type === ota && c.sync_method === "ical",
  );
  return hasCalendarLink ? "calendar" : "none";
}

function MethodChip({ method }: { method: OtaMethod }) {
  if (method === "instant") {
    return <span className="rounded-pill bg-sage-bg px-2.5 py-1 text-[12px] font-medium text-sage">Instant sync</span>;
  }
  if (method === "calendar") {
    return <span className="rounded-pill bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-ink-2">Calendar link</span>;
  }
  return <span className="rounded-pill border border-hairline px-2.5 py-1 text-[12px] text-ink-3">Not connected</span>;
}

function StatusChip({ status }: { status: string }) {
  if (status === "active") {
    return <span className={cn("rounded-pill bg-sage-bg px-2.5 py-1 text-[12px] font-medium text-sage")}>On</span>;
  }
  if (status === "setup") {
    return <span className="rounded-pill bg-amber-tint px-2.5 py-1 text-[12px] font-medium text-amber">Setting up</span>;
  }
  return <span className="rounded-pill bg-brick-tint px-2.5 py-1 text-[12px] font-medium text-brick">Needs attention</span>;
}
