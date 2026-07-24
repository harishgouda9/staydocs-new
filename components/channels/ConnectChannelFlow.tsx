"use client";

import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { Sheet } from "@/components/sheets/Sheet";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SourceDot } from "./SourceDot";
import { PropertyScopeNote } from "@/components/property/PropertyScopeNote";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { connectChannel, type ChannelActionResult } from "@/lib/actions/channels";
import { OTA_META, OTA_TYPES, type ChannelMode, type OtaType } from "@/lib/ical/channels";
import type { RoomLite } from "@/lib/hooks/useChannels";
import { cn } from "@/lib/utils";

/**
 * Connect an OTA (03-APP-FLOW Flow F Part 1): pick the site → paste its calendar
 * link → map it to one room or a room type → test & connect (runs the first
 * sync). Plain language only — never the word "iCal" (Flow F copy rule).
 */
export function ConnectChannelFlow({
  open,
  onClose,
  rooms,
  onConnected,
}: {
  open: boolean;
  onClose: () => void;
  rooms: RoomLite[];
  onConnected: (result: ChannelActionResult) => void;
}) {
  const [ota, setOta] = useState<OtaType | null>(null);
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState<ChannelMode>("room");
  const [singleRoom, setSingleRoom] = useState("");
  const [typeRooms, setTypeRooms] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The property this connection is for, latched when the sheet opened (docs/12 P3).
  const capturedPropertyId = useCapturedPropertyId();

  function reset() {
    setOta(null);
    setUrl("");
    setMode("room");
    setSingleRoom("");
    setTypeRooms([]);
    setError(null);
    setPending(false);
  }

  function close() {
    reset();
    onClose();
  }

  const roomIds = mode === "room" ? (singleRoom ? [singleRoom] : []) : typeRooms;
  const canConnect = Boolean(ota) && url.trim().length > 0 && roomIds.length > 0 && !pending;

  async function submit() {
    if (!ota) return;
    setPending(true);
    setError(null);
    const result = await connectChannel({
      propertyId: capturedPropertyId as string,
      channelType: ota,
      icalUrl: url.trim(),
      mode,
      roomIds,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.friendly);
      return;
    }
    onConnected(result);
    close();
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={ota ? `Connect ${OTA_META[ota].label}` : "Connect a site"}
      leading={
        ota ? (
          <button
            type="button"
            onClick={() => setOta(null)}
            aria-label="Back"
            className="-ml-1 flex h-8 w-8 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-muted"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>
        ) : undefined
      }
    >
      {!ota ? (
        <div className="space-y-2.5 pt-1">
          <p className="text-[13px] text-ink-2">Which site do you want to bring bookings in from?</p>
          {OTA_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setOta(type)}
              className="flex w-full items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3.5 text-left hover:bg-surface-muted"
            >
              <SourceDot type={type} />
              <span className="text-[15px] font-medium text-ink">{OTA_META[type].label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-5 pt-1">
          {/* Which property this calendar link will belong to (docs/12 P3). */}
          <PropertyScopeNote propertyId={capturedPropertyId} verb="Connecting to" />
          {/* Where to find the link */}
          <div className="rounded-card bg-surface-muted p-4">
            <p className="text-[13px] font-medium text-ink">Find your {OTA_META[ota].label} calendar link</p>
            <ol className="mt-2 space-y-1.5">
              {OTA_META[ota].importSteps.map((step, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-ink-2">
                  <span className="font-medium text-ink">{i + 1}.</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>

          <Input
            label="Paste the calendar link"
            placeholder="https://…"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            error={error ?? undefined}
          />

          {/* Mapping */}
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink-2">What does this listing cover?</p>
            <div className="grid grid-cols-2 gap-2">
              <ModeTab active={mode === "room"} onClick={() => setMode("room")} title="One room" sub="Maps to a single room" />
              <ModeTab
                active={mode === "room_type"}
                onClick={() => setMode("room_type")}
                title="A room type"
                sub="One listing, several rooms"
              />
            </div>
          </div>

          {mode === "room" ? (
            <Select
              label="Which room?"
              placeholder="Pick a room"
              value={singleRoom}
              onChange={(e) => setSingleRoom(e.target.value)}
              options={rooms.map((r) => ({ value: r.id, label: r.name }))}
            />
          ) : (
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink-2">Tick every room this listing can be sold as</p>
              <div className="space-y-2">
                {rooms.map((r) => {
                  const checked = typeRooms.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setTypeRooms((prev) =>
                          prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                        )
                      }
                      className={cn(
                        "flex w-full items-center justify-between rounded-pill border px-4 py-3 text-left text-[14px]",
                        checked ? "border-sage bg-sage-bg text-ink" : "border-hairline bg-surface text-ink-2",
                      )}
                    >
                      {r.name}
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full border",
                          checked ? "border-sage bg-sage text-surface" : "border-hairline",
                        )}
                      >
                        {checked && <Check size={13} strokeWidth={2} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && <p className="text-[13px] text-brick">{error}</p>}

          <Button fullWidth onClick={submit} disabled={!canConnect} loading={pending}>
            {pending ? "Connecting…" : "Test and connect"}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function ModeTab({
  active,
  onClick,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-card border px-3 py-3 text-left transition-colors",
        active ? "border-ink bg-surface-muted" : "border-hairline bg-surface",
      )}
    >
      <p className="text-[14px] font-medium text-ink">{title}</p>
      <p className="mt-0.5 text-[12px] text-ink-3">{sub}</p>
    </button>
  );
}
