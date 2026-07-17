"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, Plus, RefreshCw, Zap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SourceDot } from "./SourceDot";
import { AddRoomGroupFlow, SwitchToInstantConfirm } from "./InstantSyncFlows";
import {
  activateOtaChannel,
  connectProperty,
  disconnectProperty,
  triggerFullSync,
  type InstantSyncProperty,
} from "@/lib/actions/channex";
import { instantSyncKeys, useInstantSync } from "@/lib/hooks/useInstantSync";
import { channelKeys, type ChannelRow, type RoomLite } from "@/lib/hooks/useChannels";
import { OTA_META, OTA_TYPES, syncedAgo, type OtaType } from "@/lib/ical/channels";
import { cn, formatINR } from "@/lib/utils";

type Busy = { key: string } | null;
type OtaMethod = "instant" | "calendar" | "none";

/**
 * Instant sync (CX3) — the premium section of the Channels screen. Owner
 * language only: "instant sync — updates in seconds" vs "calendar link —
 * updates every 30 minutes"; never Channex/ARI/API/iCal. Free tier sees the
 * upgrade card; the section disappears entirely while the feature flag is off.
 */
export function InstantSyncSection({
  demo,
  channels,
  rooms,
  onFlash,
}: {
  demo: boolean;
  /** Calendar-link channels (for the per-OTA method chips). */
  channels: ChannelRow[];
  rooms: RoomLite[];
  onFlash: (msg: string) => void;
}) {
  const { data: state, isLoading, isError, refetch } = useInstantSync();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [groupFor, setGroupFor] = useState<InstantSyncProperty | null>(null);
  const [switching, setSwitching] = useState<{ channelId: string; message: string } | null>(null);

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

  async function onTurnOnOta(propertyId: string, ota: OtaType) {
    if (demo) return demoBlock();
    setBusy({ key: `ota-${propertyId}-${ota}` });
    const result = await activateOtaChannel(propertyId, ota);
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

  // ── Section states ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <SectionShell>
        <div className="h-24 animate-pulse rounded-card bg-surface-muted" />
      </SectionShell>
    );
  }
  if (isError || (state && !state.ok)) {
    return (
      <SectionShell>
        <div className="rounded-card border border-hairline bg-surface p-5 text-center">
          <p className="text-[14px] text-ink-2">We couldn&apos;t load instant sync.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
          >
            <RefreshCw size={15} strokeWidth={1.75} />
            Try again
          </button>
        </div>
      </SectionShell>
    );
  }
  if (!state || !state.ok) return null;
  if (!state.enabled && !demo) return null; // feature off — screen unchanged

  // Free tier: the section IS the upgrade card (09 CX3 step 4).
  if (state.limit === 0) {
    return (
      <SectionShell>
        <div className="rounded-card border border-hairline bg-surface p-5 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-tint text-amber">
            <Lock size={20} strokeWidth={1.75} />
          </span>
          <p className="mt-3 text-[15px] font-medium text-ink">Updates in seconds, not hours</p>
          <p className="mt-1 text-[13px] text-ink-2">
            When a guest books anywhere, every other site closes that room in seconds — no calendar
            links to wait on.
          </p>
          <Button className="mt-4" onClick={() => router.push("/paywall")}>
            See Pro plans
          </Button>
        </div>
      </SectionShell>
    );
  }

  return (
    <SectionShell>
      {state.properties.map((property) => {
        const conn = property.connection;
        if (!conn) {
          return (
            <div key={property.id} className="rounded-card border border-hairline bg-surface p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-bg text-sage">
                  <Zap size={18} strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium text-ink">{property.name}</p>
                  <p className="text-[13px] text-ink-2">
                    Booking sites hear about every change in seconds.
                  </p>
                </div>
              </div>
              <Button
                fullWidth
                className="mt-4"
                loading={busy?.key === `connect-${property.id}`}
                onClick={() => run(`connect-${property.id}`, () => connectProperty(property.id))}
              >
                Turn on instant sync
              </Button>
            </div>
          );
        }

        return (
          <div key={property.id} className="space-y-3 rounded-card border border-hairline bg-surface p-4">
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
                const key = `ota-${property.id}-${ota}`;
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
                        onClick={() => onTurnOnOta(property.id, ota)}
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
                onClick={() => (demo ? demoBlock() : setGroupFor(property))}
                className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
              >
                <Plus size={15} strokeWidth={1.75} />
                Add a room group
              </button>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">
              <button
                type="button"
                disabled={busy?.key === `resync-${property.id}`}
                onClick={() =>
                  run(`resync-${property.id}`, async () => {
                    const r = await triggerFullSync(property.id);
                    if (r.ok) onFlash("Everything re-synced.");
                    return r;
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
              >
                {busy?.key === `resync-${property.id}` ? (
                  <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <RefreshCw size={15} strokeWidth={1.75} />
                )}
                Resync everything
              </button>
              <button
                type="button"
                disabled={busy?.key === `off-${property.id}`}
                onClick={() => run(`off-${property.id}`, () => disconnectProperty(property.id))}
                className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-brick hover:bg-brick-tint disabled:opacity-50"
              >
                Turn off
              </button>
            </div>
          </div>
        );
      })}

      <AddRoomGroupFlow
        open={groupFor !== null}
        onClose={() => setGroupFor(null)}
        propertyId={groupFor?.id ?? ""}
        rooms={rooms}
        takenRoomIds={groupFor ? groupFor.roomTypes.flatMap((t) => t.roomIds) : []}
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
    </SectionShell>
  );
}

// ── Bits ──────────────────────────────────────────────────────────────────────

function SectionShell({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">Instant sync</h2>
        <p className="mt-0.5 text-[13px] text-ink-2">Updates in seconds, both directions.</p>
      </div>
      {children}
    </section>
  );
}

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
