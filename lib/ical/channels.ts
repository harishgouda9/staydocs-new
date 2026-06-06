/**
 * Channel (OTA) metadata + room-mapping helpers — pure, client- AND server-safe
 * (no node-ical, no I/O). Shared by the Channels UI, the server actions, the sync
 * engine, and the tests. Owner-facing copy never says "iCal" or shows a raw URL
 * as a headline (03-APP-FLOW Flow F copy rule); it says "calendar link."
 */
import type { BookingSource } from "@/lib/database.types";

/** The OTAs we connect (the iCal subset of booking_source). */
export const OTA_TYPES = ["airbnb", "booking", "agoda", "mmt"] as const;
export type OtaType = (typeof OTA_TYPES)[number];

export function isOtaType(s: string): s is OtaType {
  return (OTA_TYPES as readonly string[]).includes(s);
}

/** Per-room listing (one feed ↔ one room) vs room-type listing (one listing = N rooms). */
export type ChannelMode = "room" | "room_type";

/** In-memory mapping (camelCase) used by the planner + export. */
export interface RoomMapping {
  mode: ChannelMode;
  roomIds: string[];
}

/** The jsonb shape persisted in channels.room_mapping (snake_case, docs/05 §4). */
export interface StoredRoomMapping {
  mode: ChannelMode;
  room_ids: string[];
}

export interface OtaMeta {
  /** Owner-facing brand name. */
  label: string;
  /** The muted source-dot color token (04-UIUX-BRIEF — channel colors are dots only). */
  dotToken: `ch-${string}`;
  /** What to paste when CONNECTING (import). */
  importHint: string;
  /** Where to find the OTA's own calendar link to paste into StayDocs. */
  importSteps: string[];
  /** Step-by-step to paste OUR export link into this OTA (export). */
  exportSteps: string[];
}

/**
 * One source of truth for every OTA's labels, colors, and the guided steps both
 * directions. Kept plain-language — an owner, not an integrator, follows these.
 */
export const OTA_META: Record<OtaType, OtaMeta> = {
  airbnb: {
    label: "Airbnb",
    dotToken: "ch-airbnb",
    importHint: "Paste your Airbnb listing's calendar link",
    importSteps: [
      "Open Airbnb → Listings → your listing → Calendar.",
      "Availability → Connect to another website → Export calendar.",
      "Copy the link Airbnb shows and paste it above.",
    ],
    exportSteps: [
      "In Airbnb → Calendar → Availability → Connect another calendar.",
      "Paste this link and give it a name like “StayDocs”.",
      "Save — Airbnb will now block these dates automatically.",
    ],
  },
  booking: {
    label: "Booking.com",
    dotToken: "ch-booking",
    importHint: "Paste your Booking.com calendar (iCal) link",
    importSteps: [
      "Open the Booking.com extranet → Rates & Availability → Sync calendars.",
      "Export this property's calendar and copy the link.",
      "Paste it above.",
    ],
    exportSteps: [
      "In the Booking.com extranet → Rates & Availability → Sync calendars → Import.",
      "Paste this link and name it “StayDocs”.",
      "Save — Booking.com will block these dates on its next refresh.",
    ],
  },
  agoda: {
    label: "Agoda",
    dotToken: "ch-agoda",
    importHint: "Paste your Agoda YCS calendar link",
    importSteps: [
      "Open Agoda YCS → Promotions & Tools → Calendar sync.",
      "Export the calendar and copy the link.",
      "Paste it above.",
    ],
    exportSteps: [
      "In Agoda YCS → Calendar sync → Import calendar.",
      "Paste this link and save it as “StayDocs”.",
      "Save — Agoda will block these dates on its next refresh.",
    ],
  },
  mmt: {
    label: "MakeMyTrip",
    dotToken: "ch-mmt",
    importHint: "Paste your MakeMyTrip / Ingo calendar link",
    importSteps: [
      "Open the MakeMyTrip Connect / Ingommt extranet → Calendar sync.",
      "Export the calendar and copy the link.",
      "Paste it above.",
    ],
    exportSteps: [
      "In MakeMyTrip Connect → Calendar sync → Import calendar.",
      "Paste this link and save it as “StayDocs”.",
      "Save — MakeMyTrip will block these dates on its next refresh.",
    ],
  },
};

/** The honest latency caveat — must reach the export UI (02-TRD §5B). */
export const EXPORT_LATENCY_NOTE =
  "Online sites refresh every 1–4 hours, not instantly. Your own bookings are protected the moment you save them.";

export function otaLabel(type: BookingSource): string {
  return isOtaType(type) ? OTA_META[type].label : type;
}

// ── room_mapping (jsonb) parse / build ────────────────────────────────────────

/**
 * Read a channel's `room_mapping` jsonb into a typed RoomMapping, or null when it
 * is missing/malformed. Defaults an unknown mode to "room" only when exactly one
 * room is present (the safe per-room default).
 */
export function parseRoomMapping(raw: unknown): RoomMapping | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const ids = Array.isArray(obj.room_ids)
    ? obj.room_ids.filter((x): x is string => typeof x === "string")
    : [];
  if (ids.length === 0) return null;
  const mode: ChannelMode = obj.mode === "room_type" ? "room_type" : "room";
  return { mode, roomIds: ids };
}

/** Build the jsonb value to STORE (snake_case). A single room is always "room" mode. */
export function buildRoomMapping(mode: ChannelMode, roomIds: string[]): StoredRoomMapping {
  const ids = roomIds.filter(Boolean);
  return { mode: ids.length > 1 ? mode : "room", room_ids: ids };
}

// ── status / relative time (pure) ─────────────────────────────────────────────

export type ChannelSyncState = "ok" | "error" | "never";

export function channelSyncState(channel: {
  last_synced_at: string | null;
  sync_error: string | null;
}): ChannelSyncState {
  if (channel.sync_error) return "error";
  if (channel.last_synced_at) return "ok";
  return "never";
}

/**
 * "synced just now" / "synced 2h ago" / "synced 3d ago" — front-desk-friendly,
 * no exact timestamps (04-UIUX-BRIEF). `now` is injectable for tests.
 */
export function syncedAgo(lastSyncedAt: string | null, now: Date = new Date()): string {
  if (!lastSyncedAt) return "not synced yet";
  const then = new Date(lastSyncedAt).getTime();
  const mins = Math.floor((now.getTime() - then) / 60_000);
  if (mins < 1) return "synced just now";
  if (mins < 60) return `synced ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `synced ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `synced ${days}d ago`;
}
