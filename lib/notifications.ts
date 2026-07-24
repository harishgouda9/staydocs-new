/**
 * In-app notifications (03-APP-FLOW NOTE, docs/05 §7-8). One module, three layers:
 *
 *   - PURE helpers (no I/O): `shouldDedupe` (the 24h rule), `groupNotifications`
 *     (IST day buckets the drawer renders), `NOTIFICATION_META` (per-type icon +
 *     defaults). The tester unit-tests these — keep them free of React, Supabase
 *     and sessionStorage.
 *   - SERVER write: `createNotification(client, input)` — the single insert point
 *     every alert site calls (consolidating the old inline inserts). The caller
 *     threads its own service-role client (matching sync.ts / whatsapp-send.ts /
 *     the routes); we never make a second client. Best-effort: dedupes within 24h,
 *     logs-and-swallows, never throws.
 *   - CLIENT reads: `getRecent` / `getUnreadCount` / `markAsRead` / `markAllAsRead`
 *     — RLS-scoped via the browser client, AND demo-aware. In demo mode they
 *     read/write the sessionStorage seed and NEVER touch Supabase, NEVER throw
 *     (02-TRD §7, docs/05 §8: demo never hits these tables).
 *
 * Copy is outcome-words, sentence case, no emoji / no exclamation (04-UIUX-BRIEF).
 */
import {
  AlertTriangle,
  BellRing,
  CalendarPlus,
  CreditCard,
  MessageSquareWarning,
  type LucideIcon,
} from "lucide-react";
import { getBrowserClient, type TypedSupabaseClient } from "./supabase";
import { isDemoMode } from "./demo-mode";
import { addDays, todayIST } from "./utils";

// ── Types ──────────────────────────────────────────────────────────────────

/** The notification kinds raised across the app (docs/05 §7 + renewal_due). */
export type NotificationType =
  | "booking_new"
  | "sync_error"
  | "payment_received"
  | "conflict_blocked"
  | "whatsapp_failed"
  | "renewal_due";

/** A row as the bell + drawer consume it (the table's Row, narrowed). */
export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  related_entity_id: string | null;
  related_entity_type: string | null;
  read: boolean;
  created_at: string;
  /** Null = account-level (billing/renewal); shown on every property. */
  property_id?: string | null;
}

/** Input to `createNotification`. ownerId is the only required field besides type/title. */
export interface CreateNotificationInput {
  ownerId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  relatedEntityId?: string | null;
  relatedEntityType?: string | null;
  /**
   * Which property this alert is about (docs/12 P3). Omit for account-level
   * alerts (billing, renewals) — those surface on every property.
   */
  propertyId?: string | null;
}

/** Window during which a same-keyed notification is treated as a duplicate. */
export const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

const SELECT_COLS =
  "id,type,title,body,related_entity_id,related_entity_type,read,created_at,property_id";

// ── PURE: per-type presentation ──────────────────────────────────────────────

export interface NotificationMeta {
  icon: LucideIcon;
  /** Token for the icon tint (a named color token, never an off-palette hex). */
  tone: "sage" | "amber" | "brick" | "ink-2";
  /** Sensible title if a caller doesn't supply one. */
  defaultTitle: string;
}

/**
 * Per-type icon + tint + default title. Outcome-word copy only (never "iCal",
 * "OCR", "webhook"). Brick for things that need attention; sage for good news;
 * amber for the booking + renewal nudges; ink-2 for neutral.
 */
export const NOTIFICATION_META: Record<NotificationType, NotificationMeta> = {
  booking_new: { icon: CalendarPlus, tone: "sage", defaultTitle: "New booking added" },
  payment_received: { icon: CreditCard, tone: "sage", defaultTitle: "Payment received" },
  sync_error: { icon: AlertTriangle, tone: "brick", defaultTitle: "Sync needs attention" },
  conflict_blocked: { icon: AlertTriangle, tone: "brick", defaultTitle: "A double-booking was blocked" },
  whatsapp_failed: { icon: MessageSquareWarning, tone: "brick", defaultTitle: "Daily summary didn't send" },
  renewal_due: { icon: BellRing, tone: "amber", defaultTitle: "Your Pro plan renews soon" },
};

/** Meta for any type string, falling back to a neutral default for unknowns. */
export function metaFor(type: string): NotificationMeta {
  return (
    NOTIFICATION_META[type as NotificationType] ?? {
      icon: BellRing,
      tone: "ink-2",
      defaultTitle: "Notification",
    }
  );
}

// ── PURE: the 24h dedupe rule ─────────────────────────────────────────────────

/**
 * Should a new notification be SKIPPED because a matching one already exists
 * within the last 24h? Callers pass the same-keyed existing rows (matched on
 * owner+type+related_entity_id) — this only applies the time window, so it's
 * trivially unit-testable. True ⇒ skip the insert.
 */
export function shouldDedupe(
  existing: { created_at: string }[],
  now: Date,
  windowMs: number = DEDUPE_WINDOW_MS,
): boolean {
  const cutoff = now.getTime() - windowMs;
  return existing.some((row) => {
    const t = Date.parse(row.created_at);
    return Number.isFinite(t) && t >= cutoff;
  });
}

// ── PURE: grouping for the drawer ─────────────────────────────────────────────

export interface GroupedNotifications {
  today: NotificationRow[];
  yesterday: NotificationRow[];
  thisWeek: NotificationRow[];
  earlier: NotificationRow[];
}

/** IST calendar-day string ("yyyy-MM-dd") for a timestamp — matches todayIST(). */
function istDay(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(t));
}

/**
 * Bucket rows into Today / Yesterday / This week / Earlier by IST day. "This
 * week" = within the last 7 days but before yesterday; anything older is Earlier.
 * Order within a bucket follows the input order (callers pass newest-first).
 */
export function groupNotifications(
  rows: NotificationRow[],
  now: Date = new Date(),
): GroupedNotifications {
  const todayStr = istDay(now.toISOString());
  const yesterdayStr = addDays(todayStr, -1);
  const weekFloor = addDays(todayStr, -7); // inclusive lower bound for "this week"

  const out: GroupedNotifications = { today: [], yesterday: [], thisWeek: [], earlier: [] };
  for (const row of rows) {
    const day = istDay(row.created_at);
    if (day === todayStr) out.today.push(row);
    else if (day === yesterdayStr) out.yesterday.push(row);
    else if (day > weekFloor && day < yesterdayStr) out.thisWeek.push(row);
    else out.earlier.push(row);
  }
  return out;
}

// ── SERVER: the single write point ────────────────────────────────────────────

/**
 * Insert a notification (SERVER ONLY — INSERT is service-role per docs/05 §8).
 * Dedupes against an existing same-keyed row created in the last 24h, so a daily
 * re-run (sync, summaries) doesn't pile up duplicates. Best-effort: any failure is
 * swallowed (the alert is never worth crashing the money/booking/cron path).
 * Returns `{ created }` so a caller can count what it raised.
 */
export async function createNotification(
  client: TypedSupabaseClient,
  input: CreateNotificationInput,
): Promise<{ created: boolean }> {
  try {
    // Dedupe only when there's a key to dedupe on (owner+type+related_entity_id).
    if (input.relatedEntityId) {
      const { data: existing } = await client
        .from("notifications")
        .select("created_at")
        .eq("owner_id", input.ownerId)
        .eq("type", input.type)
        .eq("related_entity_id", input.relatedEntityId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (existing && shouldDedupe(existing, new Date())) {
        return { created: false };
      }
    }

    const { error } = await client.from("notifications").insert({
      owner_id: input.ownerId,
      property_id: input.propertyId ?? null,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      related_entity_id: input.relatedEntityId ?? null,
      related_entity_type: input.relatedEntityType ?? null,
    });
    return { created: !error };
  } catch {
    // Best-effort — never throw across the caller's hot path.
    return { created: false };
  }
}

// ── CLIENT reads (RLS-scoped + demo-aware) ────────────────────────────────────

/**
 * Rows for ONE property plus the account-level ones (docs/12 P3): a property's own
 * alerts, and billing/renewal alerts that carry no property. Passing null (no
 * active property yet) falls back to every row the owner can see.
 */
function scopeToProperty<T extends { or: (f: string) => T }>(query: T, propertyId: string | null): T {
  return propertyId ? query.or(`property_id.eq.${propertyId},property_id.is.null`) : query;
}

/** Recent notifications, newest first. Demo reads the seed; real reads via RLS. */
export async function getRecent(limit = 30, propertyId: string | null = null): Promise<NotificationRow[]> {
  if (isDemoMode()) return demoRecent(limit);
  try {
    const { data, error } = await scopeToProperty(
      getBrowserClient().from("notifications").select(SELECT_COLS),
      propertyId,
    )
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as NotificationRow[];
  } catch {
    return [];
  }
}

/** Count of unread notifications (drives the bell dot). Demo-aware; never throws. */
export async function getUnreadCount(propertyId: string | null = null): Promise<number> {
  if (isDemoMode()) return demoSeed().filter((n) => !n.read).length;
  try {
    const { count, error } = await scopeToProperty(
      getBrowserClient().from("notifications").select("id", { count: "exact", head: true }),
      propertyId,
    ).eq("read", false);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

/** Mark one notification read. Demo mutates the seed; real updates via RLS. */
export async function markAsRead(id: string): Promise<void> {
  if (isDemoMode()) {
    demoMutate((rows) => rows.map((n) => (n.id === id ? { ...n, read: true } : n)));
    return;
  }
  try {
    await getBrowserClient().from("notifications").update({ read: true }).eq("id", id);
  } catch {
    // best-effort
  }
}

/** Mark every unread notification read. Demo-aware; never throws. */
export async function markAllAsRead(): Promise<void> {
  if (isDemoMode()) {
    demoMutate((rows) => rows.map((n) => ({ ...n, read: true })));
    return;
  }
  try {
    await getBrowserClient().from("notifications").update({ read: true }).eq("read", false);
  } catch {
    // best-effort
  }
}

// ── Demo seed (sessionStorage only) ───────────────────────────────────────────

/** sessionStorage key for the demo notification seed (cleared on demo exit). */
export const DEMO_NOTIFICATIONS_KEY = "sd_demo_notifications";

/**
 * Build the demo seed fresh against `now` so timestamps span >1 bucket (Today +
 * earlier) and at least one is unread — so the demo bell shows a count and the
 * drawer renders grouped sections (03-APP-FLOW Flow E, the sales tool).
 */
function buildDemoSeed(now: Date = new Date()): NotificationRow[] {
  const nowMs = now.getTime();
  const HOUR = 3_600_000;
  const DAY = 86_400_000;
  return [
    {
      id: "demo-notif-booking",
      type: "booking_new",
      title: "New booking added",
      body: "An Airbnb booking for Sea View was added to your calendar.",
      related_entity_id: null,
      related_entity_type: "booking",
      read: false, // unread → the bell shows a dot
      created_at: new Date(nowMs - 2 * HOUR).toISOString(),
    },
    {
      id: "demo-notif-payment",
      type: "payment_received",
      title: "Payment received",
      body: "Ravi Kumar paid the balance for the Garden room.",
      related_entity_id: null,
      related_entity_type: "booking",
      read: false,
      created_at: new Date(nowMs - 5 * HOUR).toISOString(),
    },
    {
      id: "demo-notif-sync",
      type: "sync_error",
      title: "Sync conflict — resolve",
      body: "An Agoda booking clashes with an existing booking. Choose which one stays.",
      related_entity_id: null,
      related_entity_type: "channel",
      read: true, // older + read → lands in an earlier bucket
      created_at: new Date(nowMs - 2 * DAY - 3 * HOUR).toISOString(),
    },
  ];
}

function demoSeed(): NotificationRow[] {
  if (typeof sessionStorage === "undefined") return buildDemoSeed();
  try {
    const raw = sessionStorage.getItem(DEMO_NOTIFICATIONS_KEY);
    if (raw) return JSON.parse(raw) as NotificationRow[];
  } catch {
    // fall through to a fresh seed
  }
  const seeded = buildDemoSeed();
  demoWrite(seeded);
  return seeded;
}

function demoWrite(rows: NotificationRow[]): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(DEMO_NOTIFICATIONS_KEY, JSON.stringify(rows));
  } catch {
    // sessionStorage unavailable (private mode) — demo still works in-memory.
  }
}

function demoMutate(fn: (rows: NotificationRow[]) => NotificationRow[]): void {
  demoWrite(fn(demoSeed()));
}

function demoRecent(limit: number): NotificationRow[] {
  return [...demoSeed()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

/** Drop the demo notification seed (used on demo exit + signup). */
export function resetDemoNotifications(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(DEMO_NOTIFICATIONS_KEY);
  } catch {
    // ignore
  }
}

// Re-export the date helpers used in tests against this module's grouping.
export { todayIST };
