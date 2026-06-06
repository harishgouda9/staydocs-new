"use client";

import { useState } from "react";
import { ChevronDown, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { SourceDot } from "./SourceDot";
import { ExportLinkCard } from "./ExportLinkCard";
import type { ChannelRow, RoomLite } from "@/lib/hooks/useChannels";
import {
  OTA_META,
  channelSyncState,
  isOtaType,
  parseRoomMapping,
  syncedAgo,
} from "@/lib/ical/channels";
import { cn } from "@/lib/utils";

interface Busy {
  syncing: boolean;
  toggling: boolean;
  disconnecting: boolean;
  rotating: boolean;
}

/**
 * One connected channel (CS1): status dot + "synced Xh ago", expandable manage
 * (auto-sync, sync now, the echo-safe export link to paste into THIS site,
 * disconnect). Source colors are dots only (04-UIUX-BRIEF).
 */
export function ChannelCard({
  channel,
  rooms,
  exportUrl,
  busy,
  onSyncNow,
  onToggleAuto,
  onDisconnect,
  onRotate,
}: {
  channel: ChannelRow;
  rooms: RoomLite[];
  exportUrl: string;
  busy: Busy;
  onSyncNow: () => void;
  onToggleAuto: (enabled: boolean) => void;
  onDisconnect: () => void;
  onRotate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ota = isOtaType(channel.channel_type) ? channel.channel_type : null;
  const label = ota ? OTA_META[ota].label : channel.channel_type;
  const state = channelSyncState(channel);

  const mapping = parseRoomMapping(channel.room_mapping);
  const nameById = new Map(rooms.map((r) => [r.id, r.name]));
  const mappedNames = (mapping?.roomIds ?? []).map((id) => nameById.get(id) ?? "—");
  const roomSummary =
    mapping?.mode === "room_type"
      ? `Room type · ${mappedNames.length} rooms`
      : mappedNames[0] ?? "Not mapped";

  return (
    <div className="overflow-hidden rounded-card border border-hairline bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-muted"
      >
        {ota && <SourceDot type={ota} />}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-ink">{label}</p>
          <p className="mt-0.5 truncate text-[12px] text-ink-3">{roomSummary}</p>
        </div>
        <div className="text-right">
          {state === "error" ? (
            <span className="text-[12px] font-medium text-brick">Sync error</span>
          ) : (
            <span className="text-[12px] text-ink-2">{syncedAgo(channel.last_synced_at)}</span>
          )}
        </div>
        <ChevronDown
          size={18}
          strokeWidth={1.75}
          className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-hairline px-4 py-4">
          {state === "error" && channel.sync_error && (
            <p className="rounded-pill bg-brick-tint px-3 py-2 text-[12px] text-brick">{channel.sync_error}</p>
          )}

          {/* Auto-sync toggle */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[14px] font-medium text-ink">Keep it in sync</p>
              <p className="text-[12px] text-ink-3">Brings new bookings in automatically.</p>
            </div>
            <Toggle
              on={channel.auto_sync_enabled}
              disabled={busy.toggling}
              onChange={() => onToggleAuto(!channel.auto_sync_enabled)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={busy.syncing}
              className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              {busy.syncing ? (
                <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <RefreshCw size={15} strokeWidth={1.75} />
              )}
              Sync now
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              disabled={busy.disconnecting}
              className="inline-flex items-center gap-1.5 rounded-pill border border-hairline px-3 py-2 text-[13px] font-medium text-brick hover:bg-brick-tint disabled:opacity-50"
            >
              <Trash2 size={15} strokeWidth={1.75} />
              Disconnect
            </button>
          </div>

          <div>
            <p className="mb-2 text-[13px] font-medium text-ink">Paste this link into {label}</p>
            <p className="mb-2 text-[12px] text-ink-3">
              This link skips {label}&apos;s own bookings, so they never bounce back as duplicates.
            </p>
            <ExportLinkCard
              url={exportUrl}
              otaType={ota ?? undefined}
              onRotate={onRotate}
              rotating={busy.rotating}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** A hand-built switch (Tailwind only, no UI libs). Sage = on (04-UIUX-BRIEF). */
function Toggle({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-pill transition-colors disabled:opacity-50",
        on ? "bg-sage" : "bg-hairline",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-6 rounded-full bg-surface shadow-sm transition-transform",
          on ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}
