"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useActiveProperty } from "@/components/providers/ActivePropertyProvider";
import { instantSyncKeys, useInstantSync } from "@/lib/hooks/useInstantSync";
import { channelKeys, type ChannelRow, type RoomLite } from "@/lib/hooks/useChannels";
import { connectProperty, type InstantSyncProperty } from "@/lib/actions/channex";
import { InstantSyncConnected } from "./InstantSyncSection";
import {
  HERO_BENEFITS,
  HERO_SUBTITLE,
  HERO_TITLE,
  SPEED_CALENDAR,
  SPEED_INSTANT,
  upsellLine,
} from "./instantSyncCopy";

/**
 * Instant sync — the HERO of the Channels screen (docs/12 P4). It sits at the top
 * and does the selling; the calendar link is demoted to a collapsed section below.
 *
 * The free/paid branch reads the ACTIVE PROPERTY's own tier, not the account's:
 * plans are per property (docs/12 P1), so an account with one Pro property must
 * still see the upsell while looking at a Free one. The server keeps its own
 * account-level allowance check on connect — this is the display gate only.
 *
 * Order matters: connected wins over free. A connection can only exist on a paid
 * property (the server caps it), and demo mode ships a connected fixture — so an
 * owner who is already synced never gets pitched at.
 */

export type HeroKind = "loading" | "error" | "hidden" | "free" | "connect" | "connected";

export interface HeroState {
  kind: HeroKind;
  /** The active property's sync state. Null unless kind is connect/connected. */
  property: InstantSyncProperty | null;
  refetch: () => void;
}

/**
 * Resolve what the hero shows. Exported because the Channels screen needs the same
 * answer: with no hero (feature off), the calendar link is the ONLY way to sync, so
 * it must not start collapsed behind a chevron.
 */
export function useInstantSyncHero(): HeroState {
  const { data: state, isLoading, isError, refetch } = useInstantSync();
  const { activeProperty, activePropertyId, demo } = useActiveProperty();

  const resolve = (): { kind: HeroKind; property: InstantSyncProperty | null } => {
    if (isLoading) return { kind: "loading", property: null };
    if (isError || !state || !state.ok) return { kind: "error", property: null };
    if (!state.enabled && !demo) return { kind: "hidden", property: null };

    const property = state.properties.find((p) => p.id === activePropertyId) ?? null;
    // The property list and the sync state come from the same table, so a miss is a
    // momentary race between the two queries — keep the skeleton rather than guess.
    if (!property) return { kind: "loading", property: null };

    if (property.connection) return { kind: "connected", property };
    if ((activeProperty?.tier ?? "free") === "free") return { kind: "free", property };
    return { kind: "connect", property };
  };

  return { ...resolve(), refetch };
}

export function InstantSyncHero({
  demo,
  channels,
  rooms,
  onFlash,
}: {
  demo: boolean;
  /** All of this property's channels — the per-site method chips need them. */
  channels: ChannelRow[];
  rooms: RoomLite[];
  onFlash: (msg: string) => void;
}) {
  const { kind, property, refetch } = useInstantSyncHero();
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState(false);

  async function turnOn() {
    if (demo) {
      onFlash("This is a demo — create an account to turn on instant sync for your own rooms.");
      return;
    }
    if (!property) return;
    setConnecting(true);
    const result = await connectProperty(property.id);
    setConnecting(false);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: instantSyncKeys.all }),
      queryClient.invalidateQueries({ queryKey: channelKeys.all }),
    ]);
    if (!result.ok) onFlash(result.friendly);
  }

  // Feature off — the screen is calendar-link only, exactly as before CX3.
  if (kind === "hidden") return null;

  return (
    <section>
      <div className="flex overflow-hidden rounded-card bg-sage-bg">
        {/* 3px sage accent, full card height */}
        <span aria-hidden className="w-[3px] shrink-0 bg-sage" />
        <div className="min-w-0 flex-1 space-y-4 p-5">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">{HERO_TITLE}</h2>
            <p className="mt-0.5 text-[13px] text-ink-2">{HERO_SUBTITLE}</p>
          </div>

          <ul className="space-y-2.5">
            {HERO_BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-2.5">
                <Icon size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sage" />
                <span className="text-[14px] leading-snug text-ink">{text}</span>
              </li>
            ))}
          </ul>

          <SpeedStrip />

          {kind === "loading" && <div className="h-input animate-pulse rounded-pill bg-surface" />}

          {kind === "error" && (
            <div className="rounded-card bg-surface p-4 text-center">
              <p className="text-[13px] text-ink-2">We couldn&apos;t load instant sync.</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted"
              >
                <RefreshCw size={15} strokeWidth={1.75} />
                Try again
              </button>
            </div>
          )}

          {kind === "connect" && (
            <Button fullWidth loading={connecting} onClick={turnOn}>
              Turn on instant sync
            </Button>
          )}

          {kind === "connected" && property && (
            <InstantSyncConnected
              demo={demo}
              property={property}
              channels={channels}
              rooms={rooms}
              onFlash={onFlash}
            />
          )}

          {kind === "free" && <UpsellFooter />}
        </div>
      </div>
    </section>
  );
}

/** Two mini rows, a dot each — the speed difference without a table. */
function SpeedStrip() {
  return (
    <div className="space-y-1.5 rounded-pill bg-surface px-3.5 py-3">
      <p className="flex items-center gap-2 text-[13px] text-ink">
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-sage" />
        {SPEED_INSTANT}
      </p>
      <p className="flex items-center gap-2 text-[13px] text-ink-2">
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-ink-3" />
        {SPEED_CALENDAR}
      </p>
    </div>
  );
}

/** Free property: the card ends in an amber-tint footer, bled to the card edge. */
function UpsellFooter() {
  return (
    <div className="-mx-5 -mb-5 mt-1 border-t border-amber-border bg-amber-tint px-5 py-4">
      <p className="text-[14px] font-medium text-ink">{upsellLine()}</p>
      <Link
        href="/paywall"
        className="mt-1 inline-block text-[13px] font-medium text-amber underline-offset-2 hover:underline"
      >
        See plans
      </Link>
    </div>
  );
}
